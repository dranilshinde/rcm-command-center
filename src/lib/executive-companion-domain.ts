import { assessClaim, type AdvisorClaim, type AdvisorTask } from "./claim-advisor-domain";
import { ageOf, buildClaimPlan, type PlanClaim, type PlanQuery, type PlanSpoc } from "./action-plan-domain";
import { inr, outstandingAmount } from "./rcm-definitions";

export type ExecutiveClaim = PlanClaim & AdvisorClaim & {
  department: string | null; owner: string | null; payment_date: string | null;
};
export type ExecutiveTask = AdvisorTask & { claim_id: string | null; owner: string | null; contact: PlanSpoc | null };
export type ExecutivePayment = { claim_id: string; amount: number; tds_amount: number; payment_date: string | null; bank_receipt_id: string | null };
export type ExecutiveReceipt = { id: string; amount: number; receipt_date: string; match_status: string };
export type ExecutiveIntent = "overview" | "collections" | "risk" | "departments" | "owners" | "trends";
export type Period = { from: string; to: string; previousFrom: string; previousTo: string };
export function executivePayerMatches<T extends { name: string }>(text: string, payers: T[]): T[] {
  const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
  const full = payers.filter(p => ` ${normal(text)} `.includes(` ${normal(p.name)} `));
  if (full.length) { const longest = Math.max(...full.map(p => normal(p.name).length)); return full.filter(p => normal(p.name).length === longest); }
  const core = (s: string) => normal(s).replace(/\b(tpa|insurance|company|limited|ltd|pvt|private|co|general|health|india|of|services)\b/g," ").replace(/\s+/g," ").trim();
  return payers.filter(p => { const name=core(p.name); return name.length >= 3 && ` ${normal(text)} `.includes(` ${name} `); });
}
/** Refuse an unmatched named subject rather than silently answering for the whole hospital. */
export function unmatchedExecutiveSubject(text: string): string | null {
  const match = text.match(/\bhow\s+is\s+(.+?)\s+(?:performing|doing|tracking)\b/i)
    ?? text.match(/\b(?:for|about)\s+(.+?)(?:\s+(?:this|last)\s+(?:month|quarter|year)|[?.]|$)/i)
    ?? text.match(/\b(?:department|tpa|insurer)\s+named\s+([a-z][a-z ]+?)(?:\s+(?:this|last)\s+(?:month|quarter|year)|[?.]|$)/i);
  const subject = match?.[1]?.trim();
  if (!subject || /^(?:the\s+)?(?:hospital|pending claims(?: and overdue tasks)?|overdue tasks|collections|claims|departments|executive briefing|denial risk)$/i.test(subject)) return null;
  return subject;
}
const DAY = 864e5;
const closed = (s: string) => ["settled", "closed"].includes(s);
const denied = (s: string) => ["denied", "partially_rejected"].includes(s);
const openQuery = (s: string) => !["closed", "replied"].includes(s);
export function executiveIntent(text: string): ExecutiveIntent | null {
  if (/trend|compar|perform|slower|faster|pattern/i.test(text)) return "trends";
  if (/collect|receiv|cash|realisation|realization|payment|paid|tds|utr/i.test(text)) return "collections";
  if (/risk|denial|denied|reject/i.test(text)) return "risk";
  if (/responsib|owner|assign|bottleneck|who|pending activit|pending task/i.test(text)) return "owners";
  if (/department/i.test(text)) return "departments";
  if (/overview|brief|summary|action|plan|outstanding|pending|unsettled|stuck|next|claim|follow.?up/i.test(text)) return "overview";
  return null;
}
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
/** Dates are Indian calendar dates; default is month to date. */
export function executivePeriod(text: string, now: number, explicit?: { from: string; to: string }): Period {
  const local = new Date(now + 330 * 60000);
  const y = local.getUTCFullYear(), m = local.getUTCMonth();
  let from = iso(Date.UTC(y, m, 1)), to = iso(local.getTime());
  if (/yesterday/i.test(text)) from = to = iso(local.getTime() - DAY);
  else if (/today/i.test(text)) from = to;
  else if (/last month/i.test(text)) { from = iso(Date.UTC(y, m - 1, 1)); to = iso(Date.UTC(y, m, 0)); }
  else if (/last quarter/i.test(text)) { const q = Math.floor(m / 3) * 3; from = iso(Date.UTC(y, q - 3, 1)); to = iso(Date.UTC(y, q, 0)); }
  else if (/this quarter/i.test(text)) from = iso(Date.UTC(y, Math.floor(m / 3) * 3, 1));
  else if (/last year/i.test(text)) { from = `${y - 1}-01-01`; to = `${y - 1}-12-31`; }
  else if (/this year/i.test(text)) from = `${y}-01-01`;
  if (explicit) { from = explicit.from; to = explicit.to; }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
  return { from, to, previousFrom: iso(Date.parse(from) - days * DAY), previousTo: iso(Date.parse(from) - DAY) };
}
const inPeriod = (date: string | null, from: string, to: string) => Boolean(date && date.slice(0, 10) >= from && date.slice(0, 10) <= to);

export function buildExecutiveReport(input: {
  claims: ExecutiveClaim[]; queries: PlanQuery[]; tasks: ExecutiveTask[]; payments: ExecutivePayment[];
  receipts: ExecutiveReceipt[]; allocations: { bank_receipt_id: string | null; amount: number }[];
  contacts: PlanSpoc[]; intent: ExecutiveIntent; period: Period; now: number;
}) {
  const { claims, queries, tasks, payments, receipts, allocations, contacts, intent, period, now } = input;
  const qBy = new Map<string, PlanQuery[]>(), tBy = new Map<string, ExecutiveTask[]>();
  for (const q of queries) qBy.set(q.claim_id, [...(qBy.get(q.claim_id) ?? []), q]);
  for (const t of tasks) if (t.claim_id) tBy.set(t.claim_id, [...(tBy.get(t.claim_id) ?? []), t]);
  const assessed = claims.map(c => {
    const qs = qBy.get(c.id) ?? [], ts = tBy.get(c.id) ?? [];
    const advisor = assessClaim(c, qs, ts, [], now);
    return { ...c, outstanding: outstandingAmount(c), age: ageOf(c, now), advisor, queries: qs, tasks: ts };
  });
  const active = assessed.filter(c => !closed(c.status));
  const highRisk = active.filter(c => !denied(c.status) && c.advisor.band === "High");
  const watch = active.filter(c => !denied(c.status) && c.advisor.band === "Watch");
  const recordedDenied = active.filter(c => denied(c.status));
  const conflicts = assessed.filter(c => closed(c.status) && c.outstanding > 0);
  const unresolvedQueries = queries.filter(q => openQuery(q.status));
  const overdueQueries = unresolvedQueries.filter(q => q.due_at && Date.parse(q.due_at) < now);
  const activeTasks = tasks.filter(t => !["completed", "cancelled", "closed"].includes(t.status));
  const datedPayments = payments.filter(p => inPeriod(p.payment_date, period.from, period.to));
  const previousPayments = payments.filter(p => inPeriod(p.payment_date, period.previousFrom, period.previousTo));
  const sumCash = (rows: ExecutivePayment[]) => rows.reduce((s,p) => s + Number(p.amount), 0);
  const cash = sumCash(datedPayments), previousCash = sumCash(previousPayments);
  const tds = datedPayments.reduce((s,p) => s + Number(p.tds_amount), 0);
  const unallocated = receipts.filter(r => inPeriod(r.receipt_date, period.from, period.to) && ["unmatched", "partly_matched"].includes(r.match_status))
    .reduce((s,r) => s + Math.max(0, Number(r.amount) - allocations.filter(a => a.bank_receipt_id === r.id).reduce((n,a) => n + Number(a.amount), 0)), 0);
  const groups = new Map<string, { name: string; claims: number; outstanding: number; openQueries: number; denied: number; highRisk: number }>();
  for (const c of assessed) {
    const name = c.department ?? "Department not recorded";
    const g = groups.get(name) ?? { name, claims: 0, outstanding: 0, openQueries: 0, denied: 0, highRisk: 0 };
    g.claims++; g.outstanding += c.outstanding; g.openQueries += c.queries.filter(q => openQuery(q.status)).length;
    g.denied += Number(denied(c.status)); g.highRisk += Number(c.advisor.band === "High"); groups.set(name,g);
  }
  const owners = new Map<string, { name: string; claims: number; outstanding: number; overdueTasks: number }>();
  for (const c of active) {
    const name = c.owner ?? "Unassigned claim owner";
    const g = owners.get(name) ?? { name, claims: 0, outstanding: 0, overdueTasks: 0 };
    g.claims++; g.outstanding += c.outstanding; owners.set(name,g);
  }
  for (const t of activeTasks) {
    const name = t.owner ?? "Unassigned task owner";
    const g = owners.get(name) ?? { name, claims: 0, outstanding: 0, overdueTasks: 0 };
    g.overdueTasks += Number(Boolean(t.due_at && Date.parse(t.due_at) < now)); owners.set(name,g);
  }
  const cohort = (from: string, to: string) => {
    const rows = claims.filter(c => inPeriod(c.claim_date, from,to));
    const tats = rows.filter(c => closed(c.status) && outstandingAmount(c) === 0 && c.document_submitted_at && c.payment_date)
      .map(c => (Date.parse(c.payment_date ?? "") - Date.parse(c.document_submitted_at ?? "")) / DAY).filter(n => Number.isFinite(n) && n >= 0);
    return { count: rows.length, denied: rows.filter(c => denied(c.status)).length,
      denialShare: rows.length ? rows.filter(c => denied(c.status)).length / rows.length * 100 : null,
      tat: tats.length ? tats.reduce((s,n) => s+n,0) / tats.length : null, tatSample: tats.length };
  };
  const currentCohort = cohort(period.from,period.to), previousCohort = cohort(period.previousFrom,period.previousTo);
  const insights: { title: string; detail: string }[] = [];
  if (intent === "collections" || intent === "trends" || intent === "overview") {
    insights.push({ title: "Recorded cash collections", detail: `${inr(cash)} cash and ${inr(tds)} TDS in the selected payment-date period (${datedPayments.length} payment entries). TDS is not cash; bank credits are not added again.` });
    insights.push({ title: "Equal-length preceding period", detail: `${inr(previousCash)} recorded cash; change ${inr(cash - previousCash)}${previousCash > 0 ? ` (${((cash-previousCash)/previousCash*100).toFixed(1)}%)` : "; no percentage baseline"}.` });
  }
  if (intent === "trends") {
    insights.push({ title: "Claim-date cohort comparison", detail: `${currentCohort.count} current vs ${previousCohort.count} preceding claims. Current recorded denial shares: ${currentCohort.denialShare?.toFixed(1) ?? "unavailable"}% vs ${previousCohort.denialShare?.toFixed(1) ?? "unavailable"}%. These are present statuses, not historical denial incidence; newer cohorts may be immature.` });
    insights.push({ title: "Completed settlement turnaround", detail: `Current: ${currentCohort.tat?.toFixed(1) ?? "unavailable"} days (${currentCohort.tatSample} cases); preceding: ${previousCohort.tat?.toFixed(1) ?? "unavailable"} days (${previousCohort.tatSample} cases). Missing dates and residual settled balances are excluded. Small samples do not establish a trend.` });
  }
  if (highRisk.length || watch.length || intent === "risk") insights.push({ title: "Operational risk, not denial probability", detail: `${highRisk.length} high-risk and ${watch.length} watch claims, separate from ${recordedDenied.length} recorded denials. High-risk claims carry ${inr(highRisk.reduce((s,c) => s+c.outstanding,0))} approved outstanding and ${inr(highRisk.reduce((s,c) => s+c.claimed_amount,0))} billed value. Only recorded query, readiness and SLA signals are assessed.` });
  if (conflicts.length) insights.push({ title: "Closure balance conflict", detail: `${conflicts.length} settled / closed claims still show ${inr(conflicts.reduce((s,c) => s+c.outstanding,0))}. Validate receipts, TDS and authorised adjustments internally before payer chasing.` });
  if (claims.length === 1) {
    const c = claims[0];
    if (c) insights.push({ title: "Claim position", detail: buildClaimPlan(c,queries,now).causes.join(" ") });
  }
  const actionable = assessed.filter(c => !closed(c.status) || c.outstanding > 0).sort((a,b) =>
    Number(b.advisor.priority === "Today") - Number(a.advisor.priority === "Today") || b.advisor.score - a.advisor.score || b.outstanding - a.outstanding);
  const focused = intent === "risk" ? actionable.filter(c => c.advisor.signals.length > 0) : actionable;
  const priorities = focused.slice(0,20).map(c => {
    const pending = c.tasks.filter(t => !["completed", "cancelled", "closed"].includes(t.status));
    return { id: c.id, code: c.claim_code, status: c.status, department: c.department, owner: c.owner,
      outstanding: c.outstanding, claimed: c.claimed_amount, score: c.advisor.score, band: c.advisor.band,
      priority: c.advisor.priority, nextMove: closed(c.status) && c.outstanding > 0 ? "Resolve the closure balance through receipt reconciliation or an authorised categorized adjustment." : c.advisor.nextMove,
      evidence: c.advisor.signals.map(s => s.evidence),
      tasks: pending.slice(0,5).map(t => ({ title: t.title, owner: t.owner, due_at: t.due_at, contact: t.contact })),
    };
  });
  const outstanding = assessed.reduce((s,c) => s+c.outstanding,0);
  const speech = `${claims.length} accessible claims. ${inr(outstanding)} approved outstanding. ${intent === "collections" || intent === "trends" ? `${inr(cash)} cash received in the selected period, and ${inr(tds)} TDS separately. ` : ""}${highRisk.length} high operational-risk claims, ${recordedDenied.length} recorded denials, and ${overdueQueries.length} overdue queries. ${priorities[0] ? `Next: ${priorities[0].nextMove} Recorded claim owner: ${priorities[0].owner ?? "unassigned"}.` : "No actionable claims found in these accessible records."}`;
  return { count: claims.length, outstanding, cash, tds, unallocated, previousCash, highRisk: highRisk.length, watch: watch.length,
    denied: recordedDenied.length, openQueries: unresolvedQueries.length, overdueQueries: overdueQueries.length,
    overdueTasks: activeTasks.filter(t => t.due_at && Date.parse(t.due_at) < now).length,
    unassigned: active.filter(c => !c.owner).length, conflictCount: conflicts.length, insights, priorities,
    priorityTotal: focused.length, departments: [...groups.values()].sort((a,b) => b.openQueries-a.openQueries || b.outstanding-a.outstanding),
    owners: [...owners.values()].sort((a,b) => b.overdueTasks-a.overdueTasks || b.outstanding-a.outstanding), contacts,
    currentCohort, previousCohort, speech,
    gaps: [
      `${claims.filter(c => !c.department).length} claims have no recorded department; ${active.filter(c => !c.owner).length} active claims have no visible named owner. Recorded assignments are not proof of fault.`,
      `${claims.filter(c => !c.document_submitted_at).length} claims lack submission dates; ${payments.filter(p => !p.payment_date).length} payment entries lack payment dates and are excluded from period collections.`,
      "Approved outstanding excludes unapproved billed amounts. Denial risk is an operational index, not a prediction or recovery guarantee. Policy wording, clinical attachments and tariff profitability are not assessed.",
      "Payment entries reflect recorded cash, not independent bank verification. Missing or restricted records cannot establish that no payments, queries or tasks exist.",
    ] };
}