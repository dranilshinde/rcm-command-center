import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildClaimPlan, buildPayerPlan, extractClaimRef, matchPayer, speakPayer, type PlanClaim, type PlanQuery, type PlanSpoc } from "./action-plan-domain";
import { inr } from "./rcm-definitions";

const CLAIM_COLS = "id, claim_code, status, claim_date, document_submitted_at, claimed_amount, approved_amount, settled_amount, tds_amount, short_payment, escalation_level, external_claim_no, patients(full_name), hospitals(name), admissions!inner(ip_number, insurer_id, tpa_id, insurers(name), tpas(name))";
const toClaim = (c: any): PlanClaim => ({
  id: c.id, claim_code: c.claim_code, status: c.status, claim_date: c.claim_date, document_submitted_at: c.document_submitted_at,
  claimed_amount: Number(c.claimed_amount), approved_amount: Number(c.approved_amount), settled_amount: Number(c.settled_amount), tds_amount: Number(c.tds_amount),
  short_payment: c.short_payment, escalation_level: c.escalation_level, patient: c.patients?.full_name ?? null, hospital: c.hospitals?.name ?? null,
  payer: c.admissions?.tpas?.name ?? c.admissions?.insurers?.name ?? null,
});

export const getActionPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().min(2).max(300) }).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const spocs = async (col: "tpa_id" | "insurer_id", id: string) => {
      const { data: s } = await sb.from("tpa_spocs").select("name, designation, phone, email, escalation_level").eq(col, id).eq("status", "active").order("escalation_level").limit(10);
      return (s ?? []) as PlanSpoc[];
    };
    const queriesFor = async (ids: string[]) => {
      const out: PlanQuery[] = [];
      for (let i = 0; i < ids.length; i += 300) {
        const { data: q } = await sb.from("claim_queries").select("claim_id, category, due_at, status").in("claim_id", ids.slice(i, i + 300));
        out.push(...((q ?? []) as PlanQuery[]));
      }
      return out;
    };

    const ref = extractClaimRef(data.text);
    if (ref) {
      const { data: rows } = await sb.from("claims").select(CLAIM_COLS).is("deleted_at", null)
        .or(`claim_code.eq.${ref},external_claim_no.eq.${ref},initial_claim_no.eq.${ref}`).limit(1);
      const row: any = rows?.[0];
      if (row) {
        const claim = toClaim(row);
        const plan = buildClaimPlan(claim, await queriesFor([claim.id]));
        const a = row.admissions;
        const contacts = a?.tpa_id ? await spocs("tpa_id", a.tpa_id) : a?.insurer_id ? await spocs("insurer_id", a.insurer_id) : [];
        return { kind: "claim" as const, title: `Claim ${claim.claim_code}`, claim: { ...claim, ip_number: a?.ip_number ?? null }, plan, contacts,
          speech: `Claim ${claim.claim_code} for ${claim.patient ?? "the patient"}. ${inr(plan.outstanding)} outstanding after ${plan.age} days. ${plan.causes.join(" ")} ${plan.steps.length} actions recommended.` };
      }
    }

    const [{ data: tpas }, { data: ins }] = await Promise.all([sb.from("tpas").select("id, name"), sb.from("insurers").select("id, name")]);
    const payers = [...(tpas ?? []).map((p) => ({ ...p, col: "tpa_id" as const })), ...(ins ?? []).map((p) => ({ ...p, col: "insurer_id" as const }))];
    const payer = matchPayer(data.text, payers);
    if (!payer) return { kind: "none" as const, speech: ref ? `I could not find claim ${ref}.` : "I could not find a claim number or a TPA or insurer name in that request." };

    const { data: rows, error } = await sb.from("claims").select(CLAIM_COLS).is("deleted_at", null).eq(`admissions.${payer.col}`, payer.id).limit(20000);
    if (error) throw new Error("You do not have permission to view these claims.");
    const claims = (rows ?? []).map(toClaim);
    const plan = buildPayerPlan(claims, await queriesFor(claims.filter((c) => c.status === "query").map((c) => c.id)));
    return { kind: "payer" as const, title: payer.name, payerType: payer.col === "tpa_id" ? "TPA" : "Insurer", plan, contacts: await spocs(payer.col, payer.id), speech: speakPayer(payer.name, plan.summary) };
  });
