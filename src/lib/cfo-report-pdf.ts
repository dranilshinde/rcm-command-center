import type { CfoPack } from "./cfo-report.functions";
import { HIGH_TICKET, cfoNotes } from "./cfo-report-domain";
import { PdfReport } from "./pdf-report";
import { indianDate } from "./rcm-definitions";

const money = (n: number) => `Rs. ${Math.round(n).toLocaleString("en-IN")}`;
const pct = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);
const TOP = 15;

export async function buildCfoPdf(pack: CfoPack) {
  const { ar, billed, collected: c, payers, ...r } = pack.report;
  const prepared = new Date(pack.generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const pdf = await PdfReport.create("CFO Management Report", `${pack.hospital.name} · ${indianDate(r.from)} to ${indianDate(r.to)} · Open AR as of ${indianDate(r.asOf)} · Prepared ${prepared} IST`, true);
  pdf.section("1 / Live AR as of today");
  pdf.metrics([
    { label: "Open AR", value: money(ar.outstanding), hint: `${ar.count} approved claims still owed` },
    { label: "Over 90 days", value: money(ar.over90), hint: `${ar.over90Count} claims` },
    { label: `Above ${money(HIGH_TICKET)}`, value: money(ar.highTicket), hint: `${ar.highTicketCount} claims` },
    { label: "Awaiting a decision (billed)", value: money(ar.undecidedBilled), hint: `${ar.undecidedCount} claims · not in open AR` },
  ]);
  pdf.section("2 / Billed cohort: claim date in the period");
  pdf.metrics([
    { label: "Billed", value: money(billed.billed), hint: `${billed.count} claims submitted` },
    { label: "Approved so far", value: money(billed.approved), hint: `${billed.decided} claims decided` },
    { label: "Denial rate", value: pct(billed.denialRate), hint: `${billed.denied} claims denied` },
    { label: "Clean claim rate", value: pct(billed.cleanRate), hint: billed.clean === null ? "Not available for your role" : `${billed.clean} of ${billed.decided} decided` },
  ]);
  pdf.section("3 / Collected cohort: payment date in the period");
  pdf.metrics([
    { label: "Cash received", value: money(c.cash), hint: `${c.entries} payment entries` },
    { label: "TDS deducted", value: money(c.tds), hint: "Tax credit, not cash" },
    { label: "Cash realisation", value: pct(c.cashRealisation), hint: `Paid claims: ${money(c.paidCash)} of ${money(c.approved)}` },
    { label: "Realisation incl. TDS", value: pct(c.grossRealisation), hint: `${c.settledCount} paid claims` },
    { label: "Unexplained shortfall", value: money(c.leakage), hint: "After TDS and adjustments" },
    { label: "Paid above approved", value: money(c.excess), hint: "Kept separate from shortfall" },
    { label: "Average days to pay", value: c.averageDays === null ? "—" : c.averageDays.toFixed(1), hint: `${c.daysSample} settled claims with dates` },
    { label: "Unallocated bank credits", value: c.unallocatedBank === null ? "—" : money(c.unallocatedBank), hint: c.unallocatedBank === null ? "Not available for your role" : "Not in cash received" },
  ]);
  pdf.section("Open AR by age");
  pdf.table({
    head: ["Age", "Claims", "Open AR", "Share"], widths: [1.5, 0.7, 1.2, 0.7], right: [1, 2, 3],
    rows: ar.ageing.map((a) => [`${a.label} days`, String(a.count), money(a.amount), ar.outstanding > 0 ? pct((a.amount / ar.outstanding) * 100) : "—"]),
  });
  pdf.section(payers.length > TOP ? `Payer league: ${TOP} of ${payers.length} payers, largest open AR first` : "Payer league: largest open AR first");
  if (!payers.length) pdf.paragraph("No claims or payments in this period, and no open AR.");
  else pdf.table({
    head: ["Payer", "Open AR", "Over 90 days", "Claims", "Billed", "Approved", "Cash received", "Realised incl. TDS"], widths: [2, 1.1, 1.1, 0.55, 1.1, 1.1, 1.1, 0.95], right: [1, 2, 3, 4, 5, 6, 7],
    rows: payers.slice(0, TOP).map((p) => [p.name, money(p.outstanding), money(p.over90), String(p.claims), money(p.billed), money(p.approved), money(p.cash), pct(p.realisation)]),
  });
  if (billed.departments.length) {
    pdf.section(billed.departments.length > TOP ? `Billed by department: top ${TOP} of ${billed.departments.length}` : "Billed by department");
    pdf.table({
      head: ["Department", "Claims", "Billed", "Approved", "Denied", "Denial rate"], widths: [2, 0.6, 1.1, 1.1, 0.6, 0.8], right: [1, 2, 3, 4, 5],
      rows: billed.departments.slice(0, TOP).map((d) => [d.name, String(d.claims), money(d.billed), money(d.approved), String(d.denied), pct(d.denialRate)]),
    });
  }
  pdf.section("Read before quoting these figures");
  pdf.bullets(cfoNotes(pack.report, money));
  return pdf.save(`Confidential · ${pack.hospital.name} · Management report · Prepared ${prepared} IST`);
}
