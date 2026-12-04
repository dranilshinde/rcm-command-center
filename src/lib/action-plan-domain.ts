// Deterministic action-plan builder. Every number comes from database rows passed in; no guessing.
import { CLAIM_STATUS_LABEL, inr, outstandingAmount } from "./rcm-definitions";

export type PlanClaim = {
  id: string; claim_code: string; status: string; claim_date: string; document_submitted_at: string | null;
  claimed_amount: number; approved_amount: number; settled_amount: number; tds_amount: number;
  adjusted_amount?: number; short_payment?: number | null; escalation_level: number; patient?: string | null; hospital?: string | null; payer?: string | null;
};
export type PlanQuery = { claim_id: string; category: string; due_at: string | null; status: string };
export type PlanSpoc = { name: string; designation: string | null; phone: string | null; email: string | null; escalation_level: number };
export type PlanStep = { priority: 1 | 2 | 3; title: string; detail: string; claims: string[] };

export const HIGH_VALUE = 200000;
const OPEN_QUERY = (q: PlanQuery) => q.status !== "replied" && q.status !== "closed";
export const ageOf = (c: PlanClaim, now = Date.now()) =>
  Math.max(0, Math.floor((now - new Date(c.document_submitted_at ?? c.claim_date).getTime()) / 864e5));

/** Pulls a claim reference such as RCM-2026-000045 out of free text. */
export function extractClaimRef(text: string): string | null {
  const m = text.toUpperCase().match(/RCM[\s-]*(\d{4})[\s-]*(\d{1,6})/);
  if (m?.[1] && m[2]) return `RCM-${m[1]}-${m[2].padStart(6, "0")}`;
  const t = text.match(/\b[A-Z0-9][A-Z0-9/-]{5,}\d\b/i);
  return t && /\d{3,}/.test(t[0]) ? t[0] : null;
}

/** Best payer whose name appears in the text (longest name wins). */
export function matchPayer<T extends { name: string }>(text: string, payers: T[]): T | null {
  const s = ` ${text.toLowerCase().replace(/[^a-z0-9 ]/g, " ")} `;
  const clean = (n: string) => n.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\b(tpa|insurance|company|limited|ltd|pvt|private|co|general|health)\b/g, " ").replace(/\s+/g, " ").trim();
  let best: T | null = null; let len = 0;
  for (const p of payers) {
    const n = clean(p.name);
    if (n.length >= 3 && s.includes(` ${n} `) && n.length > len) { best = p; len = n.length; }
  }
  return best;
}

export function buildPayerPlan(claims: PlanClaim[], queries: PlanQuery[], now = Date.now()) {
  const open = claims.map((c) => ({ ...c, outstanding: outstandingAmount(c), age: ageOf(c, now) })).filter((c) => c.outstanding > 0 || c.status === "query");
  const blocked = open.reduce((s, c) => s + c.outstanding, 0);
  const openQ = queries.filter(OPEN_QUERY);
  const breaching = openQ.filter((q) => q.due_at && new Date(q.due_at).getTime() - now < 24 * 36e5);
  const codeOf = new Map(claims.map((c) => [c.id, c.claim_code]));
  const approvedUnpaid = open.filter((c) => c.status === "approved" && c.age > 15);
  const shortPaid = open.filter((c) => c.status === "short_paid");
  const highValue = open.filter((c) => c.outstanding >= HIGH_VALUE).sort((a, b) => b.outstanding - a.outstanding);
  const over90 = open.filter((c) => c.age > 90);
  const steps: PlanStep[] = [];
  if (breaching.length) steps.push({ priority: 1, title: `Reply to ${breaching.length} queries due within 24 hours`, detail: "Overdue or near-due query replies stop the payer from processing. Clear these first.", claims: breaching.map((q) => codeOf.get(q.claim_id) ?? "").filter(Boolean) });
  if (approvedUnpaid.length) steps.push({ priority: 1, title: `Chase payment on ${approvedUnpaid.length} approved claims (${inr(approvedUnpaid.reduce((s, c) => s + c.outstanding, 0))})`, detail: "Approved more than 15 days ago with no full settlement. Ask the SPOC for UTR and payment date.", claims: approvedUnpaid.map((c) => c.claim_code) });
  if (highValue.length) steps.push({ priority: 2, title: `Escalate ${highValue.length} high-value claims above ${inr(HIGH_VALUE)}`, detail: "Raise with the senior SPOC in the weekly payer review.", claims: highValue.slice(0, 20).map((c) => c.claim_code) });
  if (over90.length) steps.push({ priority: 2, title: `Review ${over90.length} claims older than 90 days (${inr(over90.reduce((s, c) => s + c.outstanding, 0))})`, detail: "Confirm status with the payer and decide follow-up, appeal or write-off.", claims: over90.map((c) => c.claim_code) });
  if (shortPaid.length) steps.push({ priority: 3, title: `Dispute ${shortPaid.length} short payments`, detail: "Prepare one combined deduction-recovery letter with supporting documents.", claims: shortPaid.map((c) => c.claim_code) });
  return {
    summary: { claims: open.length, blocked, over90: over90.reduce((s, c) => s + c.outstanding, 0), openQueries: openQ.length, breaching: breaching.length, highValue: highValue.length },
    steps, topClaims: [...open].sort((a, b) => b.outstanding - a.outstanding).slice(0, 15),
  };
}

export function buildClaimPlan(c: PlanClaim, queries: PlanQuery[], now = Date.now()) {
  const outstanding = outstandingAmount(c); const age = ageOf(c, now);
  const openQ = queries.filter(OPEN_QUERY);
  const causes: string[] = []; const steps: PlanStep[] = [];
  if (openQ.length) {
    const late = openQ.filter((q) => q.due_at && new Date(q.due_at).getTime() < now);
    causes.push(`${openQ.length} unanswered payer quer${openQ.length > 1 ? "ies" : "y"}${late.length ? `, ${late.length} past due` : ""}.`);
    steps.push({ priority: 1, title: "Reply to the open query", detail: "Send the requested documents and record the reply on the claim.", claims: [c.claim_code] });
  }
  if (c.status === "approved" && outstanding > 0) { causes.push(`Approved but ${inr(outstanding)} not yet received.`); steps.push({ priority: 1, title: "Ask payer for UTR and payment date", detail: "Call or email the SPOC below.", claims: [c.claim_code] }); }
  if (c.status === "short_paid") { causes.push(`Short paid; ${inr(Number(c.short_payment ?? c.approved_amount - c.settled_amount))} withheld.`); steps.push({ priority: 2, title: "Raise deduction dispute", detail: "Attach tariff and bill breakup supporting the withheld items.", claims: [c.claim_code] }); }
  if (c.status === "denied") { causes.push("Claim denied."); steps.push({ priority: 1, title: "Prepare appeal", detail: "Check the denial reason and file an appeal with clinical notes.", claims: [c.claim_code] }); }
  if (["submitted", "resubmitted", "under_processing", "query_replied"].includes(c.status)) { causes.push(`With payer for ${age} days in "${CLAIM_STATUS_LABEL[c.status] ?? c.status}".`); steps.push({ priority: age > 30 ? 1 : 3, title: "Follow up processing status", detail: "Confirm the claim is not waiting on anything from the hospital.", claims: [c.claim_code] }); }
  if (age > 45 && outstanding > 0) steps.push({ priority: 2, title: `Escalate to level ${Math.min(c.escalation_level + 1, 3)}`, detail: `Outstanding for ${age} days.`, claims: [c.claim_code] });
  if (!causes.length) causes.push(outstanding > 0 ? `${inr(outstanding)} outstanding.` : "No money outstanding on this claim.");
  return { outstanding, age, causes, steps: steps.sort((a, b) => a.priority - b.priority) };
}

export function speakPayer(name: string, s: ReturnType<typeof buildPayerPlan>["summary"]) {
  return `${name} has ${s.claims} open claims with ${inr(s.blocked)} outstanding. ${s.openQueries} queries are open, ${s.breaching} due within 24 hours. ${s.highValue} claims are above two lakh rupees.`;
}
