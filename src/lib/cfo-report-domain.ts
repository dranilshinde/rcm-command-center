// CFO report pack: three cohorts that are never mixed. Live AR ignores the period, Billed uses the claim date,
// Collected uses the payment date. Pure calculation; no database access here.
import { AGEING_BUCKETS, RECEIVABLE_STATUSES, ageingBucket, ageingLabel, outstandingAmount } from "./rcm-definitions";

export const HIGH_TICKET = 500_000;
const UNSENT = ["draft", "ready"];
const DECIDED = ["approved", "partially_rejected", "denied", "appealed", "short_paid", "settled", "closed"];
/** Claims the payer has finished paying; realisation compares these with their own approved amount. */
const PAID = ["settled", "closed", "short_paid"];
const DAY = 864e5;

export type CfoClaim = {
  id: string; claim_code: string; status: string; claim_date: string; document_submitted_at: string | null; payment_date: string | null;
  claimed_amount: number; approved_amount: number; settled_amount: number; tds_amount: number; adjusted_amount: number;
  payer: string; department: string;
};
export type CfoPayment = { claim_id: string; amount: number; tds_amount: number; payment_date: string | null; utr_number: string | null; bank_receipt_id: string | null };
export type CfoReceipt = { id: string; amount: number };
export type CfoInput = {
  claims: CfoClaim[]; payments: CfoPayment[];
  /** null = the reader's role cannot see this evidence; it is never treated as zero. */
  queries: { claim_id: string; status: string; due_at: string | null }[] | null;
  deniedClaimIds: string[] | null; receipts: CfoReceipt[] | null;
  from: string; to: string; now: number;
};

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const total = <T,>(rows: T[], pick: (r: T) => number) => r2(rows.reduce((s, r) => s + pick(r), 0));
const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
const istDate = (ts: string) => (ts.length === 10 ? ts : new Date(Date.parse(ts) + 19_800_000).toISOString().slice(0, 10));
const gap = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const within = (d: string | null, from: string, to: string) => d !== null && d.slice(0, 10) >= from && d.slice(0, 10) <= to;

export const PERIODS = {
  this_month: "This month", last_month: "Last month", this_quarter: "This quarter", last_quarter: "Last quarter",
  this_fy: "This financial year", last_fy: "Last financial year", custom: "Custom dates",
} as const;
export type PeriodKey = keyof typeof PERIODS;

/** Indian financial year: April to March. Current periods stop at today. */
export function cfoPeriod(key: Exclude<PeriodKey, "custom">, today: string) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
  const day = (yy: number, mm: number, d: number) => new Date(Date.UTC(yy, mm, d)).toISOString().slice(0, 10);
  const q = Math.floor(m / 3) * 3, fy = m >= 3 ? y : y - 1;
  switch (key) {
    case "this_month": return { from: day(y, m, 1), to: today };
    case "last_month": return { from: day(y, m - 1, 1), to: day(y, m, 0) };
    case "this_quarter": return { from: day(y, q, 1), to: today };
    case "last_quarter": return { from: day(y, q - 3, 1), to: day(y, q, 0) };
    case "this_fy": return { from: day(fy, 3, 1), to: today };
    case "last_fy": return { from: day(fy - 1, 3, 1), to: day(fy, 3, 0) };
  }
}

export function buildCfoReport(input: CfoInput) {
  const { claims, payments, queries, deniedClaimIds, receipts, from, to, now } = input;
  const today = new Date(now + 19_800_000).toISOString().slice(0, 10);
  const byId = new Map(claims.map((c) => [c.id, c]));

  // 1. Live AR — as of today, never filtered by the period.
  const receivable = claims.filter((c) => RECEIVABLE_STATUSES.includes(c.status));
  const arLines = receivable.filter((c) => outstandingAmount(c) > 0).map((c) => {
    const ageFrom = istDate(c.document_submitted_at ?? c.claim_date);
    return {
      claim: c.claim_code, payer: c.payer, department: c.department, status: c.status, ageFrom, age: Math.max(0, gap(ageFrom, today)),
      approved: c.approved_amount, cash: c.settled_amount, tds: c.tds_amount, adjusted: c.adjusted_amount, outstanding: r2(outstandingAmount(c)),
    };
  }).sort((a, b) => b.outstanding - a.outstanding);
  const undecided = receivable.filter((c) => c.approved_amount <= 0);
  const conflicts = claims.filter((c) => ["settled", "closed"].includes(c.status) && outstandingAmount(c) > 0);
  const openQueries = queries?.filter((q) => byId.has(q.claim_id) && !["closed", "replied"].includes(q.status)) ?? null;
  const high = arLines.filter((l) => l.outstanding > HIGH_TICKET);
  const over90 = arLines.filter((l) => l.age > 90);
  const ar = {
    outstanding: total(arLines, (l) => l.outstanding), count: arLines.length,
    ageing: AGEING_BUCKETS.map((_, i) => {
      const rows = arLines.filter((l) => ageingBucket(l.age) === i);
      return { label: ageingLabel(i), count: rows.length, amount: total(rows, (l) => l.outstanding) };
    }),
    over90: total(over90, (l) => l.outstanding), over90Count: over90.length,
    highTicket: total(high, (l) => l.outstanding), highTicketCount: high.length,
    undecidedCount: undecided.length, undecidedBilled: total(undecided, (c) => c.claimed_amount),
    openQueries: openQueries?.length ?? null,
    overdueQueries: openQueries?.filter((q) => q.due_at !== null && Date.parse(q.due_at) < now).length ?? null,
    missingSubmission: receivable.filter((c) => outstandingAmount(c) > 0 && !c.document_submitted_at).length,
    conflictCount: conflicts.length, conflictAmount: total(conflicts, outstandingAmount),
  };

  // 2. Billed cohort — claim date in the period.
  const inCohort = claims.filter((c) => within(c.claim_date, from, to));
  const unsent = inCohort.filter((c) => UNSENT.includes(c.status));
  const queried = queries ? new Set(queries.map((q) => q.claim_id)) : null;
  const deniedIds = new Set(deniedClaimIds ?? []);
  const billedLines = inCohort.filter((c) => !UNSENT.includes(c.status)).map((c) => {
    const denied = c.status === "denied" || deniedIds.has(c.id);
    const decided = DECIDED.includes(c.status);
    return {
      claim: c.claim_code, payer: c.payer, department: c.department, status: c.status, claimDate: c.claim_date.slice(0, 10),
      billed: c.claimed_amount, approved: c.approved_amount, decided, denied,
      clean: decided && !denied && !["partially_rejected", "appealed"].includes(c.status) && !queried?.has(c.id),
    };
  }).sort((a, b) => a.claimDate.localeCompare(b.claimDate) || a.claim.localeCompare(b.claim));
  const count = (key: "decided" | "denied" | "clean") => billedLines.filter((l) => l[key]).length;
  const departments = [...new Set(billedLines.map((l) => l.department))].map((name) => {
    const rows = billedLines.filter((l) => l.department === name);
    const denied = rows.filter((l) => l.denied).length;
    return { name, claims: rows.length, billed: total(rows, (l) => l.billed), approved: total(rows, (l) => l.approved), denied, denialRate: pct(denied, rows.length) };
  }).sort((a, b) => b.billed - a.billed);
  const billed = {
    count: billedLines.length, billed: total(billedLines, (l) => l.billed), approved: total(billedLines, (l) => l.approved),
    decided: count("decided"), denied: count("denied"), denialRate: pct(count("denied"), billedLines.length),
    clean: queried ? count("clean") : null, cleanRate: queried ? pct(count("clean"), count("decided")) : null,
    queriedCount: queried ? inCohort.filter((c) => queried.has(c.id)).length : null,
    unsentCount: unsent.length, unsentBilled: total(unsent, (c) => c.claimed_amount), departments,
  };

  // 3. Collected cohort — payment date in the period. Cash comes only from recorded payments.
  const own = payments.filter((p) => byId.has(p.claim_id));
  const cashLines = own.filter((p) => within(p.payment_date, from, to)).map((p) => {
    const c = byId.get(p.claim_id);
    return { claim: c?.claim_code ?? "", payer: c?.payer ?? "", date: (p.payment_date ?? "").slice(0, 10), utr: p.utr_number ?? "", cash: p.amount, tds: p.tds_amount };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.claim.localeCompare(b.claim));
  const settledLines = claims.filter((c) => PAID.includes(c.status) && within(c.payment_date, from, to)).map((c) => {
    const submitted = c.document_submitted_at ? istDate(c.document_submitted_at) : null;
    const paidOn = (c.payment_date ?? "").slice(0, 10);
    const days = submitted && c.status !== "short_paid" && outstandingAmount(c) === 0 ? gap(submitted, paidOn) : null;
    return {
      claim: c.claim_code, payer: c.payer, status: c.status, submitted, paidOn, approved: c.approved_amount, cash: c.settled_amount,
      tds: c.tds_amount, adjusted: c.adjusted_amount, variance: r2(c.approved_amount - c.settled_amount - c.tds_amount - c.adjusted_amount),
      days: days !== null && days >= 0 ? days : null,
    };
  }).sort((a, b) => b.variance - a.variance);
  const posted = new Map<string, number>();
  for (const p of own) posted.set(p.claim_id, (posted.get(p.claim_id) ?? 0) + p.amount);
  const unposted = claims.map((c) => ({ date: c.payment_date, amount: r2(c.settled_amount - (posted.get(c.id) ?? 0)) })).filter((x) => x.amount > 0);
  const approved = total(settledLines, (l) => l.approved);
  const paidCash = total(settledLines, (l) => l.cash), paidTds = total(settledLines, (l) => l.tds);
  const days = settledLines.flatMap((l) => (l.days === null ? [] : [l.days]));
  const allocated = new Map<string, number>();
  for (const p of payments) if (p.bank_receipt_id) allocated.set(p.bank_receipt_id, (allocated.get(p.bank_receipt_id) ?? 0) + p.amount);
  const collected = {
    cash: total(cashLines, (l) => l.cash), tds: total(cashLines, (l) => l.tds), entries: cashLines.length,
    settledCount: settledLines.length, approved, paidCash, paidTds, adjusted: total(settledLines, (l) => l.adjusted),
    cashRealisation: pct(paidCash, approved), grossRealisation: pct(paidCash + paidTds, approved),
    leakage: total(settledLines.filter((l) => l.variance > 0), (l) => l.variance),
    excess: total(settledLines.filter((l) => l.variance < 0), (l) => -l.variance),
    averageDays: days.length ? days.reduce((s, d) => s + d, 0) / days.length : null, daysSample: days.length,
    unpostedCash: total(unposted.filter((x) => within(x.date, from, to)), (x) => x.amount),
    unpostedCount: unposted.filter((x) => within(x.date, from, to)).length,
    undatedCash: total(unposted.filter((x) => !x.date), (x) => x.amount),
    unallocatedBank: receipts ? total(receipts, (r) => Math.max(0, r.amount - (allocated.get(r.id) ?? 0))) : null,
  };

  const names = new Set([...arLines, ...billedLines, ...cashLines, ...settledLines].map((l) => l.payer));
  const payers = [...names].map((name) => {
    const a = arLines.filter((l) => l.payer === name), b = billedLines.filter((l) => l.payer === name), s = settledLines.filter((l) => l.payer === name);
    const paidApproved = total(s, (l) => l.approved), realised = total(s, (l) => l.cash + l.tds);
    return {
      name, outstanding: total(a, (l) => l.outstanding), over90: total(a.filter((l) => l.age > 90), (l) => l.outstanding),
      claims: b.length, billed: total(b, (l) => l.billed), approved: total(b, (l) => l.approved),
      cash: total(cashLines.filter((l) => l.payer === name), (l) => l.cash), paidApproved, realised, realisation: pct(realised, paidApproved),
    };
  }).sort((x, y) => y.outstanding - x.outstanding || y.cash - x.cash || y.billed - x.billed);

  return { asOf: today, from, to, ar, billed, collected, payers, lines: { ar: arLines, billed: billedLines, cash: cashLines, settled: settledLines } };
}
export type CfoReport = ReturnType<typeof buildCfoReport>;

/** What the reader must know before quoting a figure. Shown on screen, in the PDF and in the workbook. */
export function cfoNotes(r: CfoReport, money: (n: number) => string): string[] {
  const { ar, billed, collected: c } = r;
  const notes = [
    "The three cohorts cover different claims. Do not divide cash received by the amount billed in the same period.",
    "Realisation, leakage and settlement time use claims whose payment date falls in the period, compared with their own approved amount and all money recorded on them. Cash received counts payment entries dated in the period, including part payments, so the two cash figures can differ.",
    "TDS is a tax credit, not cash and not leakage. It is included only in the realisation that says so.",
  ];
  if (c.unpostedCash > 0) notes.push(`${money(c.unpostedCash)} on ${c.unpostedCount} claims paid in this period has no payment entry. It is not in cash received, but is in realisation. Post these payments to make the figures agree.`);
  if (c.undatedCash > 0) notes.push(`${money(c.undatedCash)} of cash on claims has neither a payment entry nor a payment date, so it belongs to no period.`);
  if (c.unallocatedBank === null) notes.push("Unallocated bank credits are hidden for your role; do not read this as zero.");
  else if (c.unallocatedBank > 0) notes.push(`${money(c.unallocatedBank)} of bank credits dated in this period is not matched to claims and is not included in cash received.`);
  if (ar.conflictCount > 0) notes.push(`${ar.conflictCount} settled or closed claims still show ${money(ar.conflictAmount)} unpaid. This is not in open AR; check it internally first.`);
  if (ar.missingSubmission > 0) notes.push(`${ar.missingSubmission} open claims have no submission date and are aged from the claim date.`);
  if (billed.unsentCount > 0) notes.push(`${billed.unsentCount} claims worth ${money(billed.unsentBilled)} are not submitted yet and are left out of the billed figures.`);
  if (billed.cleanRate === null) notes.push("Clean claim rate is unavailable because your role cannot view payer queries.");
  else if (billed.queriedCount === 0 && billed.count > 0) notes.push("No payer query is recorded on any claim in this billed period. If queries were handled outside RCM Buddy, the clean claim rate is overstated.");
  return notes;
}
