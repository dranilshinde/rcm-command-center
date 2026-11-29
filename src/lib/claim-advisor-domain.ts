import { DENIAL_CATEGORIES, outstandingAmount, inr } from "./rcm-definitions";

export type AdvisorClaim = {
  claim_code: string; status: string; claimed_amount?: number | string | null;
  approved_amount?: number | string | null; settled_amount?: number | string | null; tds_amount?: number | string | null;
  document_submitted_at?: string | null; claim_date?: string | null; sla_due_at?: string | null;
  readiness_score?: number | null; readiness_gaps?: { label: string }[] | null;
  external_claim_no?: string | null; insurer_comments?: string | null;
};
export type AdvisorQuery = { status: string; category: string; query_text?: string | null; due_at?: string | null };
export type AdvisorTask = { status: string; task_type: string; due_at?: string | null; title: string };
export type AdvisorFollowup = { created_at: string; commitment_date?: string | null; outcome?: string | null };
export type AdvisorHistory = { to_status: string; note?: string | null; created_at: string };
export type RiskSignal = { key: string; points: number; evidence: string; action: string };

const time = (v?: string | null) => v ? Date.parse(v) : NaN;
const active = (status: string) => !["closed", "completed", "cancelled", "replied"].includes(status);
const DAY = 86400000;

/** Operational risk index, not a statistical denial probability. No model or legal assumptions. */
export function assessClaim(c: AdvisorClaim, queries: AdvisorQuery[], tasks: AdvisorTask[], followups: AdvisorFollowup[], now = Date.now()) {
  const settled = ["settled", "closed"].includes(c.status);
  const rejected = ["denied", "partially_rejected"].includes(c.status);
  const openQueries = queries.filter(q => active(q.status));
  const signals: RiskSignal[] = [];
  const add = (key: string, points: number, evidence: string, action: string) => signals.push({ key, points, evidence, action });
  if (!settled) {
    if (rejected) add("denied", 50, `Recorded status: ${c.status.replace(/_/g, " ")}.`, "Obtain the written rejection reason and verify the applicable appeal route and deadline.");
    if (c.status === "short_paid") add("short-paid", 25, "The claim is recorded as short paid.", "Request the line-item deduction sheet and reconcile against the approved amount, receipts and TDS.");
    if (openQueries.length) add("queries", 20, `${openQueries.length} payer queries remain open.`, "Reply point by point with the requested evidence and retain acknowledgement.");
    const overdue = openQueries.filter(q => time(q.due_at) < now);
    if (overdue.length) add("query-overdue", 20, `${overdue.length} query reply deadlines have passed.`, "Prioritise the overdue reply; ask the payer to confirm acceptance of the response.");
    if (c.readiness_gaps?.length) add("gaps", 15, `Recorded gaps: ${c.readiness_gaps.map(g => g.label).join(", ")}.`, "Resolve the recorded gaps and verify submission completeness.");
    if (time(c.sla_due_at) < now) add("sla", 10, "The configured claim SLA is overdue.", "Escalate against the configured payer SLA; do not assume this establishes a regulatory breach.");
    const latest = [...followups].sort((a, b) => time(b.created_at) - time(a.created_at))[0];
    if (latest && time(latest.commitment_date) + DAY <= now && outstandingAmount(c) > 0) add("promise", 15, `Latest recorded payer commitment was ${latest.commitment_date}.`, "Check receipt reconciliation and obtain a revised payment date or UTR from the SPOC.");
  }
  const score = Math.min(100, signals.reduce((sum, s) => sum + s.points, 0));
  const urgentQueries = openQueries.filter(q => time(q.due_at) <= now + DAY);
  const urgentTasks = tasks.filter(t => active(t.status) && time(t.due_at) <= now + DAY);
  const outstanding = outstandingAmount(c);
  const priority = settled ? "Closed" : urgentQueries.length || urgentTasks.length || rejected ? "Today" : signals.length || outstanding > 0 ? "Next working day" : "Routine review";
  const nextMove = settled ? "Reconcile the final statement and retain the closure evidence." : urgentQueries.length ? "Clear the overdue or next-24-hour query replies first." : urgentTasks.length ? `Address the recorded task: ${urgentTasks[0]?.title ?? "Pending task"}.` : rejected ? "Review the denial letter, validate the reason and assemble an appeal evidence pack." : c.status === "approved" && outstanding > 0 ? "Ask the payer for the payment date and UTR; verify bank matching before escalating." : signals[0]?.action ?? "Confirm submission acknowledgement and the current processing position with the payer.";
  return { score, band: settled ? "Closed" : rejected ? "Denial recorded" : score >= 50 ? "High" : score >= 20 ? "Watch" : "Low observed risk", signals, priority, outstanding, nextMove,
    urgentTasks, urgentQueries,
    missing: [c.readiness_score == null ? "Readiness assessment not available." : null, !c.document_submitted_at ? "Submission date not recorded." : null, !c.external_claim_no ? "Payer claim reference not recorded." : null, "Policy wording, hospital tariff agreement and clinical attachments have not been assessed."].filter((s): s is string => s !== null),
  };
}

type Playbook = { evidence: string[]; arguments: string[] };
const playbooks: Record<string, Playbook> = {
  documentation: { evidence: ["Payer's exact missing-document list", "Submitted document index and delivery acknowledgement", "Requested documents with page references"], arguments: ["Map each requested item to the enclosed document and page; ask the payer to specify any remaining gap.", "If a document was already delivered, cite its acknowledgement rather than claiming completeness without proof."] },
  eligibility: { evidence: ["Policy schedule and coverage dates", "Member eligibility confirmation", "Relevant benefit limits and endorsements"], arguments: ["Compare the disputed eligibility condition with the policy schedule and coverage date.", "Request the precise clause and calculation supporting any remaining restriction."] },
  authorization: { evidence: ["Authorisation letter and amendments", "Approved scope, dates and conditions", "Correspondence on treatment changes"], arguments: ["Compare the disputed service against the recorded approval and its conditions.", "Do not treat authorisation as an unconditional payment guarantee; address exclusions or variations explicitly."] },
  coding: { evidence: ["Diagnosis and procedure coding sheet", "Discharge summary and operative report", "Bill-to-code mapping"], arguments: ["Have the coding team validate the disputed code against the documented procedure.", "Explain any correction and request reprocessing without adding undocumented diagnoses."] },
  billing: { evidence: ["Itemised final bill", "Approval and deduction sheet", "Receipt, TDS and credit-note reconciliation"], arguments: ["Reconcile each disputed line with the supporting bill and payment statement.", "Separate genuine billing corrections, TDS and patient liability from contested payer deductions."] },
  tariff: { evidence: ["Hospital-payer agreement effective on treatment date", "Applicable package and tariff schedule", "Deduction line-item calculation"], arguments: ["Compare the deducted line with the applicable contracted rate and package inclusions.", "Claim a tariff mismatch only where the effective agreement and calculation support it."] },
  medical_necessity: { evidence: ["Treating clinician's signed justification", "Clinical chronology and investigations", "Procedure, ICU or progress notes relevant to the dispute"], arguments: ["Ask the treating clinician to connect the intervention to the documented clinical findings.", "Request clinician-to-clinician review; do not invent symptoms, severity or treatment necessity."] },
  policy_exclusion: { evidence: ["Policy wording and endorsements", "Exact exclusion cited in the denial", "Clinical facts relevant to that clause"], arguments: ["Compare the cited exclusion with the applicable wording and documented facts.", "Challenge only a supported misapplication; if exclusion applies, document alternatives rather than promising recovery."] },
  timely_filing: { evidence: ["Applicable contractual filing deadline", "Submission and delivery timestamps", "Documented reason for delay and payer correspondence"], arguments: ["Demonstrate timely delivery where supported by timestamps and the applicable deadline.", "If late, request discretionary reconsideration with evidence; do not invent an extension or statutory time limit."] },
  duplicate: { evidence: ["Claim identifiers and admission dates", "Earlier claim and settlement references", "Resubmission correspondence"], arguments: ["Explain whether this is a resubmission, corrected bill or distinct episode using unique references.", "Verify that no double recovery is being requested."] },
  administrative: { evidence: ["Rejection letter", "Administrative requirement and corrected record", "Delivery acknowledgement"], arguments: ["Identify the specific administrative defect and show the correction.", "Request reprocessing and written confirmation of any remaining issue."] },
  other: { evidence: ["Written denial or deduction reason", "Applicable policy and hospital-payer agreement", "Claim submission and correspondence chronology"], arguments: ["Request a written, itemised reason and the exact supporting clause.", "Respond only to verified issues and attach evidence for each disputed point."] },
};

export function appealStrategy(c: AdvisorClaim, category: string, reason: string, payer: string) {
  const book = playbooks[category] ?? playbooks["other"];
  if (!book) throw new Error("Appeal guidance unavailable");
  const label = DENIAL_CATEGORIES[category] ?? DENIAL_CATEGORIES["other"] ?? "Other";
  const disputed = ["denied", "partially_rejected", "short_paid", "appealed"].includes(c.status);
  const draft = [
    `Subject: ${disputed ? "Request for reconsideration" : "Claim clarification"} — ${c.external_claim_no || c.claim_code}`,
    `To: ${payer || "Payer claims review team"}`,
    `Hospital reference: ${c.claim_code}`,
    `Recorded claimed amount: ${inr(Number(c.claimed_amount ?? 0))}; approved receivable outstanding: ${inr(outstandingAmount(c))}.`,
    `Issue for review: ${label}.`,
    `Recorded reason / staff assessment: ${reason.trim() || "Written payer reason not yet recorded; please provide it."}`,
    "Please provide or confirm the itemised grounds and applicable policy or agreement clause for this decision.",
    "For staff verification before submission:",
    ...book.arguments.map((s, i) => `${i + 1}. ${s}`),
    "Evidence pack to verify and attach:", ...book.evidence.map(s => `- ${s}`),
    "Please review the supported disputed items, advise any remaining requirements, and confirm the next review date and escalation contact.",
    "Draft for hospital review — evidence attachments and applicable appeal deadline must be verified before sending.",
  ].join("\n\n");
  return { ...book, draft };
}