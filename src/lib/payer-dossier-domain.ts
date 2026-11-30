import { AGEING_BUCKETS, ageingLabel, DENIAL_CATEGORIES, inr, outstandingAmount } from "./rcm-definitions";

export type DossierClaim = {
  id: string; claim_code: string; status: string; claim_date: string;
  document_submitted_at: string | null; payment_date: string | null;
  claimed_amount: number; approved_amount: number; settled_amount: number; tds_amount: number;
};
export type DossierDenial = { claim_id: string; category: string; amount: number; recovered_amount: number; status: string };

/** A claim-date cohort, not a cash-period ledger. No probability or tariff inference. */
export function buildPayerDossier(claims: DossierClaim[], denials: DossierDenial[], now: number, targetDays: number | null) {
  const sum = (key: "claimed_amount" | "approved_amount" | "settled_amount" | "tds_amount") => claims.reduce((s, c) => s + Number(c[key]), 0);
  const totals = { claimed: sum("claimed_amount"), approved: sum("approved_amount"), cash: sum("settled_amount"), tds: sum("tds_amount") };
  const open = claims.map(c => {
    const from = c.document_submitted_at;
    const days = from ? Math.floor((now - Date.parse(from)) / 864e5) : NaN;
    return { ...c, outstanding: outstandingAmount(c), age: Number.isFinite(days) && days >= 0 ? days : null };
  }).filter(c => c.outstanding > 0);
  const outstanding = open.reduce((s, c) => s + c.outstanding, 0);
  const aging = AGEING_BUCKETS.map(([lo, hi], i) => {
    const rows = open.filter(c => c.age !== null && c.age >= lo && c.age <= hi);
    return { label: ageingLabel(i), count: rows.length, amount: rows.reduce((s, c) => s + c.outstanding, 0) };
  });
  const unknownAge = open.filter(c => c.age === null).reduce((s, c) => s + c.outstanding, 0);
  const tat = claims.filter(c => ["settled", "closed"].includes(c.status) && c.approved_amount > 0 && outstandingAmount(c) === 0 && c.document_submitted_at && c.payment_date)
    .map(c => (Date.parse(c.payment_date ?? "") - Date.parse(c.document_submitted_at ?? "")) / 864e5).filter(n => Number.isFinite(n) && n >= 0);
  const categories = new Map<string, { category: string; count: number; amount: number; recovered: number; unresolved: number }>();
  const ids = new Set(claims.map(c => c.id));
  for (const d of denials.filter(d => ids.has(d.claim_id))) {
    const g = categories.get(d.category) ?? { category: d.category, count: 0, amount: 0, recovered: 0, unresolved: 0 };
    g.count++; g.amount += Number(d.amount); g.recovered += Number(d.recovered_amount);
    if (d.status !== "closed") g.unresolved += Math.max(Number(d.amount) - Number(d.recovered_amount), 0);
    categories.set(d.category, g);
  }
  const reasons = [...categories.values()].sort((a,b) => b.unresolved - a.unresolved);
  const denied = claims.filter(c => c.status === "denied");
  const submitted = claims.filter(c => !["draft", "ready"].includes(c.status));
  const balanceConflicts = open.filter(c => ["settled", "closed"].includes(c.status));
  const conflictAmount = balanceConflicts.reduce((s,c) => s + c.outstanding, 0);
  const over90 = open.filter(c => !["settled", "closed"].includes(c.status) && c.age !== null && c.age > 90).reduce((s,c) => s + c.outstanding, 0);
  const approvedPending = open.filter(c => c.status === "approved").reduce((s,c) => s + c.outstanding, 0);
  const agenda: { title: string; evidence: string; ask: string }[] = [];
  if (balanceConflicts.length) agenda.push({ title: "Validate balance / status conflicts first", evidence: `${balanceConflicts.length} settled or closed claims still show ${inr(conflictAmount)} approved outstanding.`, ask: "Reconcile receipts, TDS and closure records internally before treating these balances as payer debt. These cases are excluded from aged recovery asks." });
  if (approvedPending > 0) agenda.push({ title: "Convert approvals to cash", evidence: `${inr(approvedPending)} outstanding on approved claims.`, ask: "Agree a claim-wise release schedule, named payer owner and UTR delivery date." });
  if (over90 > 0) agenda.push({ title: "Clear aged receivables", evidence: `${inr(over90)} outstanding more than 90 days after recorded submission.`, ask: "Review the aged annexure; obtain a dated decision or payment commitment for each case." });
  if (reasons.length) {
    const first = reasons[0];
    if (first) agenda.push({ title: "Resolve recurring deductions and denials", evidence: `${DENIAL_CATEGORIES[first.category] ?? first.category}: ${first.count} recorded cases; ${inr(first.unresolved)} unresolved.`, ask: "Request itemised reasons and the applicable contract or policy clause; review supporting evidence before agreeing recovery amounts." });
  }
  if (tat.length && targetDays !== null) agenda.push({ title: "Review settlement turnaround", evidence: `Completed-claim average ${(tat.reduce((s,n)=>s+n,0)/tat.length).toFixed(1)} days; configured payer target ${targetDays} days.`, ask: "Validate the target against the signed agreement and agree a review cadence for delayed cases." });
  agenda.push({ title: "Prepare the commercial rate discussion", evidence: `${claims.length} claims with ${inr(totals.claimed)} billed in this cohort. Contract tariffs and cost margins are not available in this report.`, ask: "Bring the signed tariff, package mix, excluded items and service costs. Do not infer a rate increase from collection figures alone." });
  const months = [...new Set(claims.map(c => c.claim_date.slice(0,7)))].sort().map(month => {
    const rows = claims.filter(c => c.claim_date.startsWith(month));
    return { month, claims: rows.length, claimed: rows.reduce((s,c)=>s+c.claimed_amount,0), cash: rows.reduce((s,c)=>s+c.settled_amount,0), outstanding: rows.reduce((s,c)=>s+outstandingAmount(c),0) };
  });
  return { totals, count: claims.length, outstanding, openCount: open.length, over90, approvedPending,
    cashRealisation: totals.claimed > 0 ? totals.cash / totals.claimed * 100 : null,
    denialShare: submitted.length ? denied.length / submitted.length * 100 : null,
    deniedCount: denied.length, submittedCount: submitted.length,
    averageTat: tat.length ? tat.reduce((s,n)=>s+n,0)/tat.length : null, tatSample: tat.length,
    aging, unknownAge, reasons, agenda, months, balanceConflictCount: balanceConflicts.length, conflictAmount,
    topClaims: open.sort((a,b)=>b.outstanding-a.outstanding).slice(0,30),
    missingSubmission: claims.filter(c => !c.document_submitted_at).length,
  };
}