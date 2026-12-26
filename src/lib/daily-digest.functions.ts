import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DIGEST_RULES, buildDailyDigest, istDate, type DigestClaim, type DigestPromise, type DigestQuery } from "./daily-digest";
import { RECEIVABLE_STATUSES } from "./rcm-definitions";
import { contractWatch } from "./payer-governance";

const PAGE = 500;

export const getDailyDigest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const [{ data: allowed, error: accessError }, hospital] = await Promise.all([
      sb.rpc("has_permission", { _user_id: context.userId, _module: "dashboard", _action: "VIEW" }),
      sb.from("hospitals").select("id, name").eq("id", data.hospitalId).is("deleted_at", null).maybeSingle(),
    ]);
    if (accessError || !allowed) throw new Error("You do not have access to the morning briefing.");
    if (hospital.error || !hospital.data) throw new Error("This hospital is unavailable in your access scope.");
    const generatedAt = new Date().toISOString(), now = Date.parse(generatedAt), today = istDate(now);
    const fail = () => new Error("Could not read every record, so no partial briefing was prepared. Please try again.");

    // Every page is read: a briefing built from a capped sample would under-report what is pending.
    const claims: DigestClaim[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data: rows, error } = await sb.from("claims")
        .select("id, claim_code, status, claim_date, document_submitted_at, payment_date, next_followup_at, claimed_amount, approved_amount, settled_amount, tds_amount, adjusted_amount, admissions(insurers(name), tpas(name))")
        .eq("hospital_id", data.hospitalId).is("deleted_at", null).in("status", [...RECEIVABLE_STATUSES, "draft", "ready"]).order("id").range(offset, offset + PAGE - 1);
      if (error) throw fail();
      for (const { admissions, ...c } of rows ?? []) claims.push({ ...c, payer: admissions?.tpas?.name ?? admissions?.insurers?.name ?? null });
      if ((rows?.length ?? 0) < PAGE) break;
    }
    const queries: DigestQuery[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data: rows, error } = await sb.from("claim_queries").select("claim_id, due_at, cycle_number")
        .eq("hospital_id", data.hospitalId).eq("status", "open").or(`due_at.lte."${today}T23:59:59+05:30",cycle_number.gte.2`).order("id").range(offset, offset + PAGE - 1);
      if (error) throw fail();
      queries.push(...(rows ?? []));
      if ((rows?.length ?? 0) < PAGE) break;
    }
    const promises: DigestPromise[] = [];
    const since = istDate(now - DIGEST_RULES.promiseLookbackDays * 864e5);
    for (let offset = 0; ; offset += PAGE) {
      const { data: rows, error } = await sb.from("claim_followups").select("claim_id, commitment_date, commitment_amount, created_at")
        .eq("hospital_id", data.hospitalId).not("commitment_date", "is", null).gte("commitment_date", since).order("id").range(offset, offset + PAGE - 1);
      if (error) throw fail();
      for (const r of rows ?? []) if (r.commitment_date) promises.push({ ...r, commitment_date: r.commitment_date });
      if ((rows?.length ?? 0) < PAGE) break;
    }
    // Contract alerts are an extra notice; staff without payer access simply see none.
    const { data: contractRows } = await sb.from("payer_contracts").select("id, expiry_date, tariff_review_date, notice_days, status, insurers(name), tpas(name)")
      .eq("hospital_id", data.hospitalId).neq("status", "ended").limit(2000);
    const contracts = (contractRows ?? []).map((c) => ({ id: c.id, payer: c.tpas?.name ?? c.insurers?.name ?? "—", ...contractWatch(c, today) }))
      .filter((c) => c.alert).sort((a, b) => a.daysLeft - b.daysLeft);
    return { hospital: hospital.data.name, generatedAt, contracts, digest: buildDailyDigest(claims, queries, promises, now) };
  });
