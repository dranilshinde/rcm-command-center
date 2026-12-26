import { cycleLabel, isRepeat } from "./query-escalator";
import { CLAIM_STATUS_LABEL, RECEIVABLE_STATUSES, indianDate, inr, outstandingAmount } from "./rcm-definitions";

// Morning briefing engine. Pure: no patient names or clinical details ever enter it, so the email version is safe to forward.

export type DigestClaim = {
  id: string; claim_code: string; status: string; claim_date: string;
  document_submitted_at: string | null; payment_date: string | null; next_followup_at: string | null;
  claimed_amount: number; approved_amount: number; settled_amount: number; tds_amount: number; adjusted_amount: number;
  payer: string | null;
};
export type DigestQuery = { claim_id: string; due_at: string | null; cycle_number?: number };
export type DigestPromise = { claim_id: string; commitment_date: string; commitment_amount: number | null; created_at: string };
export type DigestRow = { id: string; claim_code: string; payer: string; status: string; amount: number; days: number; note: string };
export type DigestSection = { key: string; title: string; hint: string; count: number; amount: number; rows: DigestRow[] };

export const DIGEST_RULES = { agedDays: 90, highValue: 100000, highValueDays: 45, unsubmittedDays: 3, promiseLookbackDays: 90, listSize: 15 } as const;

/** Calendar date in India (UTC+5:30) for a moment in time. */
export const istDate = (ms: number) => new Date(ms + 19800000).toISOString().slice(0, 10);
const dayOf = (v: string) => (v.length <= 10 ? v : istDate(Date.parse(v)));
const daysBetween = (later: string, earlier: string) => Math.round((Date.parse(later) - Date.parse(earlier)) / 864e5);
/** Money in question: approved balance once the payer has approved, otherwise the billed amount still awaiting a decision. */
const atStake = (c: DigestClaim) => (Number(c.approved_amount) > 0 ? outstandingAmount(c) : Number(c.claimed_amount));

export function buildDailyDigest(claims: DigestClaim[], queries: DigestQuery[], promises: DigestPromise[], now: number) {
  const today = istDate(now);
  const byId = new Map(claims.map((c) => [c.id, c]));
  const receivable = claims.filter((c) => RECEIVABLE_STATUSES.includes(c.status) && atStake(c) > 0);
  const row = (c: DigestClaim, days: number, note: string, amount = atStake(c)): DigestRow =>
    ({ id: c.id, claim_code: c.claim_code, payer: c.payer ?? "Payer not recorded", status: CLAIM_STATUS_LABEL[c.status] ?? c.status, amount, days, note });
  const section = (key: string, title: string, hint: string, rows: DigestRow[], sort: (a: DigestRow, b: DigestRow) => number): DigestSection =>
    ({ key, title, hint, count: rows.length, amount: rows.reduce((s, r) => s + r.amount, 0), rows: [...rows].sort(sort).slice(0, DIGEST_RULES.listSize) });
  const byAmount = (a: DigestRow, b: DigestRow) => b.amount - a.amount || b.days - a.days;
  const byDays = (a: DigestRow, b: DigestRow) => b.days - a.days || b.amount - a.amount;

  const red: DigestRow[] = [];
  for (const c of receivable) {
    const age = daysBetween(today, dayOf(c.document_submitted_at ?? c.claim_date));
    if (age > DIGEST_RULES.agedDays) red.push(row(c, age, `Pending more than ${DIGEST_RULES.agedDays} days`));
    else if (atStake(c) >= DIGEST_RULES.highValue && age > DIGEST_RULES.highValueDays) red.push(row(c, age, `High value, pending more than ${DIGEST_RULES.highValueDays} days`));
  }

  // Only the latest promise on a claim counts; an older broken one was replaced by the payer's newer date.
  const latest = new Map<string, DigestPromise>();
  for (const p of promises) { const cur = latest.get(p.claim_id); if (!cur || p.created_at > cur.created_at) latest.set(p.claim_id, p); }
  const broken: DigestRow[] = [];
  for (const p of latest.values()) {
    const c = byId.get(p.claim_id);
    if (!c || !RECEIVABLE_STATUSES.includes(c.status) || atStake(c) <= 0 || p.commitment_date >= today) continue;
    if (c.payment_date && dayOf(c.payment_date) >= p.commitment_date) continue;
    broken.push(row(c, daysBetween(today, p.commitment_date), `Payer promised payment by ${indianDate(p.commitment_date)}`, Number(p.commitment_amount ?? 0) > 0 ? Number(p.commitment_amount) : atStake(c)));
  }

  const queryRows = new Map<string, DigestRow>();
  // Repeat rounds are listed even before they fall due: a 2nd or 3rd query is the last chance before rejection.
  const repeatRows = new Map<string, DigestRow & { cycle: number }>();
  for (const q of queries) {
    const c = byId.get(q.claim_id);
    if (!c) continue;
    const cycle = Number(q.cycle_number ?? 1);
    if (isRepeat(cycle) && cycle > (repeatRows.get(c.id)?.cycle ?? 1)) {
      const late = q.due_at ? daysBetween(today, dayOf(q.due_at)) : 0;
      const when = !q.due_at ? "no reply date set" : late > 0 ? `reply overdue by ${late} day${late === 1 ? "" : "s"}` : late === 0 ? "reply due today" : `reply due ${indianDate(dayOf(q.due_at))}`;
      repeatRows.set(c.id, { ...row(c, Math.max(late, 0), `${cycleLabel(cycle)} from the payer — ${when}`), cycle });
    }
    if (!q.due_at) continue;
    const late = daysBetween(today, dayOf(q.due_at));
    if (late < 0) continue;
    const prev = queryRows.get(c.id);
    if (!prev || late > prev.days) queryRows.set(c.id, row(c, late, late === 0 ? "Reply due today" : `Reply overdue by ${late} day${late === 1 ? "" : "s"}`));
  }

  const followups: DigestRow[] = [];
  for (const c of receivable) {
    if (!c.next_followup_at) continue;
    const late = daysBetween(today, dayOf(c.next_followup_at));
    if (late >= 0) followups.push(row(c, late, late === 0 ? "Follow-up due today" : `Follow-up overdue by ${late} day${late === 1 ? "" : "s"}`));
  }

  const unsubmitted: DigestRow[] = [];
  for (const c of claims) {
    if (c.status !== "draft" && c.status !== "ready") continue;
    const age = daysBetween(today, dayOf(c.claim_date));
    if (age >= DIGEST_RULES.unsubmittedDays) unsubmitted.push(row(c, age, `Not submitted ${age} days after the claim date`, Number(c.claimed_amount)));
  }

  return {
    date: today,
    kpis: {
      liveOutstanding: receivable.reduce((s, c) => s + outstandingAmount(c), 0),
      awaitingDecision: receivable.filter((c) => Number(c.approved_amount) <= 0).reduce((s, c) => s + Number(c.claimed_amount), 0),
      openClaims: receivable.length,
    },
    sections: [
      section("red", "Red alerts", "Old or high-value claims that need a senior push today", red, byAmount),
      section("repeat", "Repeat query radar", "2nd or later query on the same claim — high rejection risk, reply within 24 hours (12 hours from the 3rd)", [...repeatRows.values()].map(({ cycle: _cycle, ...r }) => r), byDays),
      section("promises", "Broken payment promises", "The promised date has passed and no payment is recorded", broken, byDays),
      section("queries", "Query replies due", "Open payer queries due today or already overdue", [...queryRows.values()], byDays),
      section("followups", "Follow-ups due", "Payer follow-ups planned for today or earlier", followups, byDays),
      section("unsubmitted", "Not yet submitted", "Draft or ready claims still waiting to go to the payer", unsubmitted, byDays),
    ],
  };
}
export type DailyDigest = ReturnType<typeof buildDailyDigest>;

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
export const digestSubject = (d: DailyDigest, hospital: string) => `Morning briefing ${indianDate(d.date)} — ${hospital}`;

/** Email version (inline styles only, so mail apps keep the layout). claimUrl builds a link to a claim. */
export function digestHtml(d: DailyDigest, hospital: string, claimUrl: (id: string) => string) {
  const cell = "padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;";
  const kpi = (label: string, value: string) => `<td style="padding:10px 12px;border:1px solid #e5e7eb;"><div style="font-size:11px;color:#6b7280;text-transform:uppercase;">${esc(label)}</div><div style="font-size:18px;font-weight:700;color:#1A2A5E;">${esc(value)}</div></td>`;
  const sections = d.sections.map((s) => `
    <h3 style="margin:22px 0 4px;font-size:15px;color:#1A2A5E;">${esc(s.title)} — ${s.count} claim${s.count === 1 ? "" : "s"}${s.count ? `, ${esc(inr(s.amount))}` : ""}</h3>
    <p style="margin:0 0 8px;font-size:12px;color:#6b7280;">${esc(s.hint)}</p>
    ${s.count === 0 ? `<p style="margin:0;font-size:13px;color:#15803d;">Nothing pending here.</p>` : `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
      <tr style="background:#f3f4f6;text-align:left;"><th style="${cell}">Claim</th><th style="${cell}">Payer</th><th style="${cell}">Status</th><th style="${cell}text-align:right;">Amount</th><th style="${cell}">Why</th></tr>
      ${s.rows.map((r) => `<tr><td style="${cell}"><a href="${esc(claimUrl(r.id))}" style="color:#C8102E;">${esc(r.claim_code)}</a></td><td style="${cell}">${esc(r.payer)}</td><td style="${cell}">${esc(r.status)}</td><td style="${cell}text-align:right;">${esc(inr(r.amount))}</td><td style="${cell}">${esc(r.note)}</td></tr>`).join("")}
    </table>${s.count > s.rows.length ? `<p style="margin:6px 0 0;font-size:12px;color:#6b7280;">Showing the top ${s.rows.length} of ${s.count}.</p>` : ""}`}`).join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:760px;color:#111827;">
    <div style="height:6px;background:#C8102E;"></div>
    <div style="background:#1A2A5E;color:#ffffff;padding:14px 16px;"><div style="font-size:18px;font-weight:700;">RCM Buddy — Morning briefing</div><div style="font-size:13px;">${esc(hospital)} · ${esc(indianDate(d.date))}</div></div>
    <table cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:14px;width:100%;"><tr>
      ${kpi("Approved, still unpaid", inr(d.kpis.liveOutstanding))}${kpi("Billed, awaiting decision", inr(d.kpis.awaitingDecision))}${kpi("Open claims with payers", String(d.kpis.openClaims))}
    </tr></table>${sections}
    <p style="margin-top:22px;font-size:11px;color:#6b7280;">Prepared from live RCM Buddy records. Patient names and clinical details are left out on purpose.</p>
  </div>`;
}

export function digestText(d: DailyDigest, hospital: string) {
  const lines = [digestSubject(d, hospital), "", `Approved, still unpaid: ${inr(d.kpis.liveOutstanding)}`, `Billed, awaiting decision: ${inr(d.kpis.awaitingDecision)}`, `Open claims with payers: ${d.kpis.openClaims}`];
  for (const s of d.sections) {
    lines.push("", `${s.title.toUpperCase()} — ${s.count} claim${s.count === 1 ? "" : "s"}${s.count ? `, ${inr(s.amount)}` : ""}`);
    if (!s.count) lines.push("Nothing pending here.");
    for (const r of s.rows) lines.push(`- ${r.claim_code} | ${r.payer} | ${inr(r.amount)} | ${r.note}`);
    if (s.count > s.rows.length) lines.push(`(top ${s.rows.length} of ${s.count})`);
  }
  return lines.join("\n");
}
