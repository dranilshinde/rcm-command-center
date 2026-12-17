import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FIELD_PROOF_BUCKET, fieldSubmissionSchema } from "./field-submission";

const searchSchema = z.object({
  search: z.string().trim().max(100).optional(),
  hospitalId: z.string().uuid().optional(),
  claimId: z.string().uuid().optional(),
});

export const listFieldClaims = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => searchSchema.parse(input))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    let query = sb
      .from("claims")
      .select(
        "id, claim_code, external_claim_no, initial_claim_no, case_ref_id, status, claim_date, claimed_amount, readiness_score, readiness_gaps, sla_due_at, scheme_checklist, hospital_id, hospitals(name), patients(full_name, uhid), admissions(ip_number, discharge_date, insurer_id, tpa_id, insurers(name), tpas(name))",
        { count: "exact" },
      )
      .is("deleted_at", null)
      .in("status", ["draft", "ready"])
      .order("admissions(discharge_date)", { ascending: true, nullsFirst: false })
      .order("sla_due_at", { ascending: true, nullsFirst: false })
      .order("claim_date", { ascending: true })
      .limit(40);
    if (data.hospitalId) query = query.eq("hospital_id", data.hospitalId);
    if (data.claimId) query = query.eq("id", data.claimId);
    if (data.search) {
      const search = data.search.replace(/[%,().]/g, "");
      const filters = [
        `claim_code.ilike.%${search}%`,
        `external_claim_no.ilike.%${search}%`,
        `initial_claim_no.ilike.%${search}%`,
        `case_ref_id.ilike.%${search}%`,
      ];
      if (search) {
        let patients = sb
          .from("patients")
          .select("id")
          .is("deleted_at", null)
          .or(`full_name.ilike.%${search}%,uhid.ilike.%${search}%,member_id.ilike.%${search}%`)
          .limit(50);
        if (data.hospitalId) patients = patients.eq("hospital_id", data.hospitalId);
        const { data: matches } = await patients;
        const ids = (matches ?? []).map((patient) => patient.id);
        if (ids.length) filters.push(`patient_id.in.(${ids.join(",")})`);
      }
      query = query.or(filters.join(","));
    }
    const { data: rows, count, error } = await query;
    if (error) throw new Error("We could not load claims awaiting submission.");
    const { withFilingCountdown } = await import("./timely-filing.server");
    return { rows: await withFilingCountdown(sb, rows ?? [], Date.now()), total: count ?? 0 };
  });

function submissionError(message: string) {
  const allowed = [
    "Government scheme submission blocked:",
    "Sign in to",
    "Claim not found",
    "You do not have permission",
    "This claim has already",
    "Choose hand delivery",
    "Enter the inward",
    "Enter who received",
    "Enter the courier",
    "Submission time",
    "Notes must",
    "Proof file name",
    "Proof does not belong",
    "Upload the acknowledgement",
    "Proof must be",
    "duplicate key",
    "row-level security",
  ];
  if (allowed.some((prefix) => message.startsWith(prefix))) {
    if (message.includes("duplicate key"))
      return "This proof was already used. Go back and attach it again.";
    if (message.includes("row-level security"))
      return "You do not have permission to submit this claim or upload its proof.";
    return message;
  }
  return "We could not complete the field submission. Check the claim before trying again.";
}

export const recordFieldSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => fieldSubmissionSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { data: result, error } = await context.supabase.rpc("record_field_submission", {
      _claim_id: data.claimId,
      _channel: data.channel,
      _acknowledgement_ref: data.acknowledgementRef,
      _received_by: data.receivedBy ?? "",
      _courier_name: data.courierName ?? "",
      _submitted_at: data.submittedAt,
      _external_claim_no: data.externalClaimNo ?? "",
      _notes: data.notes ?? "",
      _proof_path: data.proofPath,
      _original_file_name: data.originalFileName,
    });
    if (error) throw new Error(submissionError(error.message));
    return result as {
      id: string;
      claimId: string;
      claimCode: string;
      status: string;
      acknowledgementRef: string;
    };
  });

export const getSubmissionProofLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ submissionId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { data: submission, error } = await context.supabase
      .from("claim_submissions")
      .select("proof_path")
      .eq("id", data.submissionId)
      .maybeSingle();
    if (error || !submission)
      throw new Error("This submission proof is unavailable or you do not have access.");
    const { data: link, error: linkError } = await context.supabase.storage
      .from(FIELD_PROOF_BUCKET)
      .createSignedUrl(submission.proof_path, 120);
    if (linkError || !link) throw new Error("We could not open this proof. Please try again.");
    return { url: link.signedUrl };
  });
