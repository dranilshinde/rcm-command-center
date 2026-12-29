import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildCfoReport, type CfoClaim } from "./cfo-report-domain";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "Enter a valid date");

/** Reads every row; a failed page stops the report instead of producing a partial one. */
async function allRows<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const { data, error } = await read(all.length, all.length + 999);
    if (error) throw new Error("Some records could not be read, so no report was prepared. Please try again.");
    if (!data?.length) return all;
    all.push(...data);
  }
}

export const getCfoReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid(), from: date, to: date }).refine((x) => x.from <= x.to, "Start date must be before end date").parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase, h = data.hospitalId;
    const can = async (module: string) => {
      const r = await sb.rpc("has_permission", { _user_id: context.userId, _module: module, _action: "VIEW" });
      if (r.error) throw new Error("Could not verify your access. Please try again.");
      return Boolean(r.data);
    };
    const [ar, claimsOk, settlements, queriesOk, denialsOk, bankOk] = await Promise.all(["ar", "claims", "settlements", "queries", "denials", "reconciliation"].map(can));
    if (!ar || !claimsOk || !settlements) throw new Error("The CFO report needs viewing access to Claims, AR Management and Settlements.");
    const hospital = await sb.from("hospitals").select("id, name").eq("id", h).is("deleted_at", null).maybeSingle();
    if (hospital.error || !hospital.data) throw new Error("This hospital is unavailable in your access scope.");

    const [rows, payments, queries, denials, receipts] = await Promise.all([
      allRows((a, b) => sb.from("claims")
        .select("id, claim_code, status, claim_date, document_submitted_at, payment_date, claimed_amount, approved_amount, settled_amount, tds_amount, adjusted_amount, admissions(insurers(name), tpas(name), departments(name))")
        .eq("hospital_id", h).is("deleted_at", null).order("id").range(a, b)),
      allRows((a, b) => sb.from("claim_payments").select("claim_id, amount, tds_amount, payment_date, utr_number, bank_receipt_id").eq("hospital_id", h).order("id").range(a, b)),
      queriesOk ? allRows((a, b) => sb.from("claim_queries").select("claim_id, status, due_at").eq("hospital_id", h).order("id").range(a, b)) : null,
      denialsOk ? allRows((a, b) => sb.from("denials").select("claim_id").eq("hospital_id", h).eq("kind", "denial").order("id").range(a, b)) : null,
      bankOk ? allRows((a, b) => sb.from("bank_receipts").select("id, amount").eq("hospital_id", h).in("match_status", ["unmatched", "partly_matched"])
        .gte("receipt_date", data.from).lte("receipt_date", data.to).order("id").range(a, b)) : null,
    ]);
    const claims: CfoClaim[] = rows.map(({ admissions: a, ...c }) => ({
      ...c, claimed_amount: Number(c.claimed_amount), approved_amount: Number(c.approved_amount), settled_amount: Number(c.settled_amount),
      tds_amount: Number(c.tds_amount), adjusted_amount: Number(c.adjusted_amount),
      payer: a?.tpas?.name ?? a?.insurers?.name ?? "Payer not recorded", department: a?.departments?.name ?? "Department not recorded",
    }));
    const now = Date.now();
    return {
      hospital: hospital.data, generatedAt: new Date(now).toISOString(),
      report: buildCfoReport({
        claims, queries, now, from: data.from, to: data.to,
        payments: payments.map((p) => ({ ...p, amount: Number(p.amount), tds_amount: Number(p.tds_amount) })),
        deniedClaimIds: denials?.map((d) => d.claim_id) ?? null,
        receipts: receipts?.map((r) => ({ id: r.id, amount: Number(r.amount) })) ?? null,
      }),
    };
  });
export type CfoPack = Awaited<ReturnType<typeof getCfoReport>>;
