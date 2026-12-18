import type { getPayerDossier } from "./payer-dossier.functions";
import { PdfReport } from "./pdf-report";
import { CLAIM_STATUS_LABEL, DENIAL_CATEGORIES, indianDate } from "./rcm-definitions";
import type { getTeamTargets } from "./team-targets.functions";
import { CREDIT_LABEL, METRICS, PACE_LABEL, type Credit, type MetricKey } from "./team-targets";

type TeamData = Awaited<ReturnType<typeof getTeamTargets>>;
type DossierData = Awaited<ReturnType<typeof getPayerDossier>>;

const money = (n: number) => `Rs. ${Math.round(Number(n)).toLocaleString("en-IN")}`;
const pct = (n: number | null) => n === null ? "—" : `${n.toFixed(1)}%`;
const metric = (key: MetricKey, value: number) => METRICS.find((m) => m.key === key)?.money ? money(value) : Math.round(value).toLocaleString("en-IN");
const prepared = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export type ScorecardPdfMeta = { hospital: string; period: string; credit: Credit; generatedAt?: Date };

export async function buildScorecardPdf(data: TeamData, meta: ScorecardPdfMeta) {
  const generatedAt = meta.generatedAt ?? new Date();
  const pdf = await PdfReport.create(
    data.weekly ? "Weekly Staff Scorecard" : "Team Targets vs Achievement",
    `${meta.hospital} · ${meta.period} · Credit: ${CREDIT_LABEL[meta.credit]} · Prepared ${prepared(generatedAt)} IST`,
    true,
  );
  const cashTarget = data.totals.targets.cash;
  const cashAchieved = data.totals.achieved.cash;
  pdf.metrics([
    { label: data.seesTeam ? "Team cash collected" : "My cash collected", value: money(cashAchieved), hint: cashTarget ? `${Math.round(cashAchieved / cashTarget * 100)}% of ${money(cashTarget)}` : "No cash target set" },
    { label: data.weekly ? "Week elapsed" : "Month elapsed", value: `${Math.round(data.progress.share * 100)}%`, hint: data.progress.daysLeft ? `${data.progress.daysLeft} of ${data.progress.days} days left` : "Period closed or not started" },
    { label: "Achieved / on track", value: `${data.counts.achieved} / ${data.counts.onTrack}`, hint: "People meeting or keeping pace" },
    { label: "Lagging", value: String(data.counts.lagging), hint: `${data.counts.none} without a target` },
  ]);
  pdf.paragraph(meta.credit === "owner"
    ? "Work is credited to the person each claim is assigned to, whoever recorded it. This view is separate from recorded-by credit; the two are never added together."
    : "Work is credited to the person who recorded it: payments by payment date, settlements, recoveries, appeals and follow-ups entered by that person.");
  const uncredited = METRICS.filter((m) => data.uncredited[m.key] > 0);
  if (uncredited.length) pdf.paragraph(`${meta.credit === "owner" ? "On claims with no owner assigned" : "Not credited to anyone"}: ${uncredited.map((m) => `${m.label} ${metric(m.key, data.uncredited[m.key])}`).join(" · ")}`);
  pdf.section("Person-wise targets and achievement");
  if (!data.rows.length) pdf.paragraph("No team members or recorded work are available for this period.");
  else pdf.table({
    head: [...(data.seesTeam ? ["#"] : []), "Person", ...METRICS.map((m) => m.label), "Pace"],
    widths: [...(data.seesTeam ? [0.35] : []), 1.5, 1.25, 0.85, 1.1, 0.85, 0.85, 1.05],
    right: data.seesTeam ? [0, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5],
    rows: data.rows.map((row, index) => [
      ...(data.seesTeam ? [String(index + 1)] : []),
      `${row.name}${row.title ? `\n${row.title}` : ""}`,
      ...METRICS.map((m) => {
        const item = row.metrics.find((x) => x.key === m.key);
        const target = row.targets[m.key];
        const achieved = row.achieved[m.key];
        const base = `${metric(m.key, achieved)}${target > 0 ? ` / ${metric(m.key, target)}` : ""}`;
        const change = row.previous ? `\n${achieved - row.previous[m.key] === 0 ? "Same as last week" : `${achieved >= row.previous[m.key] ? "+" : "-"}${metric(m.key, Math.abs(achieved - row.previous[m.key]))} vs last week`}` : "";
        return `${base}${item?.pct !== null && item?.pct !== undefined ? ` (${item.pct}%)` : ""}${change}`;
      }),
      `${PACE_LABEL[row.state]}${row.score !== null ? ` · ${row.score}%` : ""}`,
    ]),
  });
  pdf.paragraph(data.weekly
    ? "A week runs Monday to Sunday and is measured against 7 days' share of that month's target. Count targets round up so a small target does not become zero."
    : "On track means achievement is at or ahead of the share of the month that has passed. Overall pace lags when any set target lags.");
  return pdf.save(`Confidential · ${meta.hospital} · Internal management report · Generated ${prepared(generatedAt)} IST`);
}

export async function buildPayerDossierPdf(r: DossierData) {
  const d = r.report;
  const generatedAt = new Date(r.generatedAt);
  const pdf = await PdfReport.create(
    "Payer Negotiation Dossier",
    `${r.hospital.name} · ${r.payer.name} (${r.kind === "tpa" ? "TPA" : "Insurer"}) · Claim-date cohort ${indianDate(r.from)} to ${indianDate(r.to)} · Prepared ${prepared(generatedAt)} IST`,
  );
  const score = r.score.graded
    ? `Grade ${r.score.grade} · ${r.score.label} · score ${r.score.score}/100 · realised ${pct(r.score.realisation)} · deducted ${pct(r.score.deduction)} · ${r.score.averageDays === null ? "no payment-date sample" : `average payment ${r.score.averageDays.toFixed(1)} days`} · ${r.score.concluded} concluded claims.`
    : `Not graded: ${r.score.concluded} concluded claims in this cohort; at least 5 are needed.`;
  pdf.paragraph(score, 9);
  pdf.paragraph(r.contract
    ? `Contract: ${r.contract.watch.label} · expiry ${indianDate(r.contract.expiry_date)} · status ${r.contract.status}${r.contract.settlement_days ? ` · agreed settlement ${r.contract.settlement_days} days` : ""}${r.contract.reference_no ? ` · reference ${r.contract.reference_no}` : ""}.`
    : "Contract: not recorded. The configured payer target is not proof of a contractual deadline.");
  pdf.metrics([
    { label: "Approved outstanding", value: money(d.outstanding), hint: `${d.openCount} claims · approved less cash and TDS` },
    { label: "Cash realisation / billed", value: pct(d.cashRealisation), hint: `${money(d.totals.cash)} / ${money(d.totals.claimed)}` },
    { label: "Completed settlement TAT", value: d.averageTat === null ? "—" : `${d.averageTat.toFixed(1)} days`, hint: `${d.tatSample} fully paid claims with dates` },
    { label: "Current denied share", value: pct(d.denialShare), hint: `${d.deniedCount} denied / ${d.submittedCount} non-draft` },
  ]);
  pdf.paragraph(`Cohort: ${d.count} accessible claims · billed ${money(d.totals.claimed)} · approved ${money(d.totals.approved)} · cash ${money(d.totals.cash)} · TDS ${money(d.totals.tds)}. Cash is the current recorded receipt total for this claim cohort, not receipts during the selected dates.`);
  if (d.balanceConflictCount > 0) pdf.paragraph(`Balance check required: ${d.balanceConflictCount} settled or closed claims show ${money(d.conflictAmount)} outstanding. Validate internally before chasing the payer.`, 9);

  pdf.section("01 / Meeting agenda and negotiation asks");
  pdf.table({ head: ["#", "Evidence", "Meeting ask"], widths: [0.3, 1.6, 1.6], rows: d.agenda.map((a, i) => [String(i + 1), `${a.title}\n${a.evidence}`, a.ask]) });

  pdf.section("02 / Receivables ageing");
  pdf.table({
    head: ["Age since recorded submission", "Claims", "Approved outstanding"], widths: [2, 0.6, 1.2], right: [1, 2],
    rows: [...d.aging.map((a) => [`${a.label} days`, String(a.count), money(a.amount)]), ["Submission date missing", "—", money(d.unknownAge)]],
  });

  pdf.section("03 / Recorded denial and deduction patterns");
  if (!r.deductionsAvailable) pdf.paragraph("Deduction evidence is unavailable for your role; no deduction conclusions are included.");
  else if (!d.reasons.length) pdf.paragraph("No recovery records in this cohort. This does not establish that no deductions occurred.");
  else pdf.table({
    head: ["Category", "Records", "Recorded", "Recovered", "Unresolved"], widths: [1.5, 0.55, 0.85, 0.85, 0.85], right: [1, 2, 3, 4],
    rows: d.reasons.map((g) => [DENIAL_CATEGORIES[g.category] ?? g.category, String(g.count), money(g.amount), money(g.recovered), money(g.unresolved)]),
  });
  pdf.paragraph("Recovery case amounts are separate from approved outstanding; do not add these totals together.");

  pdf.section("04 / Monthly claim cohorts");
  if (!d.months.length) pdf.paragraph("No claim cohorts are available for this selection.");
  else pdf.table({
    head: ["Claim month", "Claims", "Billed", "Cash to date", "Approved outstanding"], widths: [1, 0.55, 1, 1, 1.2], right: [1, 2, 3, 4],
    rows: d.months.map((m) => [m.month, String(m.claims), money(m.claimed), money(m.cash), money(m.outstanding)]),
  });

  pdf.section("05 / Priority claim annexure");
  pdf.paragraph(`${d.topClaims.length} largest approved balances of ${d.openCount} outstanding claims. Patient names are excluded.`);
  if (d.topClaims.length) pdf.table({
    head: ["Claim", "Status", "Days since submission", "Outstanding"], widths: [1.2, 1.1, 0.9, 1], right: [2, 3],
    rows: d.topClaims.map((c) => [c.claim_code, CLAIM_STATUS_LABEL[c.status] ?? c.status, c.age === null ? "Unknown" : String(c.age), money(c.outstanding)]),
  });

  pdf.section("06 / Payer meeting contacts");
  if (!r.contacts.length) pdf.paragraph("No active payer contact recorded for this hospital.");
  else pdf.table({
    head: ["Level", "Name and designation", "Email", "Phone"], widths: [0.4, 1.2, 1.25, 0.8],
    rows: r.contacts.map((c) => [`L${c.escalation_level}`, `${c.name}${c.designation ? `\n${c.designation}` : ""}`, c.email ?? "No email", c.phone ?? "No phone"]),
  });

  pdf.section("Evidence gaps and meeting preparation");
  pdf.bullets([
    `${d.missingSubmission} claims lack a recorded submission date; ageing and settlement TAT exclude missing dates.`,
    `Configured payer target: ${r.payer.target_payment_days === null ? "not set" : `${r.payer.target_payment_days} days`}. Validate it against the signed agreement.`,
    "Tariff schedules, service profitability, historical status transitions and bank verification are not analysed in this pack.",
    "Agree a named owner, due date, evidence required and next review date for every meeting commitment. Live meeting minutes and commitments remain in the app.",
  ]);
  if (r.payer.relationship_notes) { pdf.section("Recorded relationship notes"); pdf.paragraph(r.payer.relationship_notes, 8.8); }
  return pdf.save(`Confidential · ${r.hospital.name} · Leadership review only · Figures reflect accessible records at preparation time`);
}
