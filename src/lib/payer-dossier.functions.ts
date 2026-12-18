import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildPayerDossier, type DossierClaim, type DossierDenial } from "./payer-dossier-domain";
import { contractWatch, istToday, scorePayer } from "./payer-governance";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s, "Enter a valid date");
export const getPayerDossier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ hospitalId: z.string().uuid(), payerId: z.string().uuid(), kind: z.enum(["tpa", "insurer"]), from: date, to: date })
    .refine(d => d.from <= d.to, "Start date must be before end date").parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const { data: allowed, error: accessError } = await sb.rpc("has_permission", { _user_id: context.userId, _module: "ar", _action: "VIEW" });
    if (accessError || !allowed) throw new Error("You do not have access to payer dossiers.");
    const col = data.kind === "tpa" ? "tpa_id" : "insurer_id";
    const [hospitalResult, payerResult, denialPermission] = await Promise.all([
      sb.from("hospitals").select("id, name").eq("id", data.hospitalId).is("deleted_at", null).maybeSingle(),
      sb.from(data.kind === "tpa" ? "tpas" : "insurers").select("id, name, target_payment_days, relationship_notes").eq("id", data.payerId).is("deleted_at", null).maybeSingle(),
      sb.rpc("has_permission", { _user_id: context.userId, _module: "denials", _action: "VIEW" }),
    ]);
    if (!hospitalResult.data || hospitalResult.error || !payerResult.data || payerResult.error) throw new Error("Hospital or payer is unavailable in your access scope.");
    if (denialPermission.error) throw new Error("Could not verify deduction access. Try again.");
    const claims: DossierClaim[] = [];
    // Fetch every page: never label a capped sample as a whole-hospital report.
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await sb.from("claims")
        .select(`id, claim_code, status, claim_date, document_submitted_at, payment_date, claimed_amount, approved_amount, settled_amount, tds_amount, adjusted_amount, admissions!inner(${col})`)
        .eq("hospital_id", data.hospitalId).eq(`admissions.${col}`, data.payerId).is("deleted_at", null)
        .gte("claim_date", data.from).lte("claim_date", data.to).order("id").range(offset, offset + 499);
      if (error) throw new Error("Could not read all claims. No partial dossier was generated.");
      claims.push(...(rows ?? []));
      if ((rows?.length ?? 0) < 500) break;
    }
    const denials: DossierDenial[] = [];
    if (denialPermission.data) {
      for (let i = 0; i < claims.length; i += 200) {
        for (let offset = 0; ; offset += 500) {
          const { data: rows, error } = await sb.from("denials").select("claim_id, category, amount, recovered_amount, status")
            .eq("hospital_id", data.hospitalId).in("claim_id", claims.slice(i,i+200).map(c => c.id)).order("id").range(offset,offset+499);
          if (error) throw new Error("Could not read deduction evidence. No partial dossier was generated.");
          denials.push(...(rows ?? []));
          if ((rows?.length ?? 0) < 500) break;
        }
      }
    }
    const { data: contacts, error } = await sb.from("tpa_spocs").select("id, name, designation, email, phone, escalation_level")
      .eq(col, data.payerId).eq("status", "active").or(`hospital_id.is.null,hospital_id.eq.${data.hospitalId}`).order("escalation_level");
    if (error) throw new Error("Could not read the payer contacts.");
    const { data: contract } = await sb.from("payer_contracts").select("reference_no, expiry_date, tariff_review_date, notice_days, cashless_tier, settlement_days, status")
      .eq("hospital_id", data.hospitalId).eq(col, data.payerId).maybeSingle();
    const generatedAt = new Date().toISOString();
    return { hospital: hospitalResult.data, payer: payerResult.data, kind: data.kind, from: data.from, to: data.to, generatedAt,
      deductionsAvailable: Boolean(denialPermission.data), contacts: contacts ?? [],
      score: scorePayer(claims), contract: contract ? { ...contract, watch: contractWatch(contract, istToday()) } : null,
      report: buildPayerDossier(claims, denials, Date.parse(generatedAt), payerResult.data.target_payment_days) };
  });