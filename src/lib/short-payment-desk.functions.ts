import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { deskState, deskStats, disputedAmount, resolveLimit, type ContestRule } from "./short-payment-desk";

const RULE_COLS = "id, hospital_id, insurer_id, tpa_id, min_amount, exclude_copay, reply_days";
const istToday = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);

/** Every short-payment record the signed-in user may see, measured against that hospital's (and payer's) own limit. */
export const getShortPaymentDesk = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const records: any[] = [];
    for (let offset = 0; ; ) {
      const { data: page, error } = await sb.from("denials")
        .select("id, kind, category, reason, amount, status, appeal_submitted_at, recovered_amount, resolution_note, created_at, claim_id, hospital_id, hospitals(name), claims(claim_code, approved_amount, settled_amount, tds_amount, adjusted_amount, copay, patients(full_name), admissions(insurer_id, tpa_id, insurers(name), tpas(name)))")
        .eq("kind", "short_payment").order("id").range(offset, offset + 499);
      if (error) throw new Error("You do not have permission to view short payments.");
      if (!page?.length) break;
      records.push(...page); offset += page.length;
    }
    const { data: ruleRows, error: ruleError } = await sb.from("short_payment_rules").select(RULE_COLS).limit(5000);
    if (ruleError) throw new Error("Could not read the contest limits. Refresh to try again.");
    const rules = (ruleRows ?? []) as ContestRule[];
    const today = istToday();
    const rows = records.map((d) => {
      const c = d.claims ?? {}; const a = c.admissions ?? {};
      const limit = resolveLimit(rules, d.hospital_id, a.insurer_id ?? null, a.tpa_id ?? null);
      const open = d.status === "open" || d.status === "appealed";
      const disputed = open ? disputedAmount(c, limit.excludeCopay) : 0;
      return {
        ...d, hospital: d.hospitals?.name ?? "—", payer: a.tpas?.name ?? a.insurers?.name ?? "—",
        approved: Number(c.approved_amount ?? 0), received: Number(c.settled_amount ?? 0), tds: Number(c.tds_amount ?? 0), adjusted: Number(c.adjusted_amount ?? 0),
        disputed, recovered: Number(d.recovered_amount ?? 0), limit, ...deskState(d.status, disputed, limit, d.appeal_submitted_at, today),
      };
    }).sort((x, y) => y.disputed - x.disputed || x.id.localeCompare(y.id));
    return { rows, stats: deskStats(rows), hospitals: new Set(rows.map((r) => r.hospital_id)).size };
  });

export const getContestRules = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const [rules, insurers, tpas, admin] = await Promise.all([
      sb.from("short_payment_rules").select(RULE_COLS).eq("hospital_id", data.hospitalId),
      sb.from("insurers").select("id, name").is("deleted_at", null).order("name").limit(1000),
      sb.from("tpas").select("id, name").is("deleted_at", null).order("name").limit(1000),
      sb.rpc("is_hospital_admin", { _user_id: context.userId, _hospital_id: data.hospitalId }),
    ]);
    if (rules.error) throw new Error("Could not read this hospital's contest limits.");
    return { rules: (rules.data ?? []) as ContestRule[], insurers: insurers.data ?? [], tpas: tpas.data ?? [], canEdit: admin.data === true };
  });

export const saveContestRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    hospitalId: z.string().uuid(),
    payerType: z.enum(["hospital", "insurer", "tpa"]),
    payerId: z.string().uuid().nullable(),
    minAmount: z.number().min(0).max(10_000_000),
    excludeCopay: z.boolean().optional(),
    replyDays: z.number().int().min(1).max(180).optional(),
  }).refine((v) => (v.payerType === "hospital") === (v.payerId === null), "Choose a payer.").parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const insurer_id = data.payerType === "insurer" ? data.payerId : null;
    const tpa_id = data.payerType === "tpa" ? data.payerId : null;
    const values = {
      min_amount: data.minAmount, updated_by: context.userId,
      ...(data.payerType === "hospital" ? { exclude_copay: data.excludeCopay ?? false, reply_days: data.replyDays ?? 15 } : {}),
    };
    let find = sb.from("short_payment_rules").select("id").eq("hospital_id", data.hospitalId);
    find = insurer_id ? find.eq("insurer_id", insurer_id) : find.is("insurer_id", null);
    find = tpa_id ? find.eq("tpa_id", tpa_id) : find.is("tpa_id", null);
    const { data: existing } = await find.maybeSingle();
    // Row-level security allows these writes only for the hospital's administrators.
    const { data: saved, error } = existing
      ? await sb.from("short_payment_rules").update(values).eq("id", existing.id).select("id")
      : await sb.from("short_payment_rules").insert({ hospital_id: data.hospitalId, insurer_id, tpa_id, ...values }).select("id");
    if (error || !saved?.length) return { ok: false as const, error: "Only this hospital's administrators can change contest limits." };
    return { ok: true as const };
  });

export const deleteContestRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: gone, error } = await context.supabase.from("short_payment_rules").delete().eq("id", data.id).select("id");
    if (error || !gone?.length) return { ok: false as const, error: "Only this hospital's administrators can remove a payer limit." };
    return { ok: true as const };
  });
