// Audit workbook: claim lines are plain values, every total is a live formula over them. Loads exceljs on demand.
import type { CfoPack } from "./cfo-report.functions";
import { HIGH_TICKET, cfoNotes } from "./cfo-report-domain";
import { AGEING_BUCKETS, CLAIM_STATUS_LABEL, indianDate, inr } from "./rcm-definitions";

const RED = "FFC8102E", NAVY = "FF1A2A5E", WHITE = "FFFFFFFF", SOFT = "FFF6F7FB", GREY = "FF6B7280";
const MONEY = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;#,##0.00', DATE = "dd-mm-yyyy", PCT = "0.0%";
const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
type F = { formula: string; result: number | string };
type Value = string | number | Date | F | null;
type Col = { head: string; width: number; fmt?: string };
const day = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);
const yes = (b: boolean) => (b ? "Yes" : "No");
const status = (s: string) => CLAIM_STATUS_LABEL[s] ?? s;
const share = (p: number | null) => (p === null ? "" : p / 100);

export async function buildCfoWorkbook(pack: CfoPack): Promise<Uint8Array> {
  const mod = await import("exceljs");
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const { report: r } = pack, { ar, billed, collected: c, lines } = r;
  const wb = new ExcelJS.Workbook();
  wb.creator = "RCM Buddy";
  wb.calcProperties.fullCalcOnLoad = true;

  const sheet = (name: string, title: string, cols: Col[], tab = NAVY) => {
    const ws = wb.addWorksheet(name, {
      properties: { tabColor: { argb: tab } }, views: [{ state: "frozen", ySplit: 3, showGridLines: false }],
      pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "3:3" },
    });
    ws.mergeCells(1, 1, 1, cols.length);
    const t = ws.getCell(1, 1);
    t.value = title; t.font = { bold: true, size: 14, color: { argb: WHITE } }; t.fill = fill(NAVY); t.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(1).height = 28;
    ws.getCell(2, 1).value = `${pack.hospital.name} · ${indianDate(r.from)} to ${indianDate(r.to)} · AR as of ${indianDate(r.asOf)}`;
    ws.getCell(2, 1).font = { italic: true, size: 10, color: { argb: GREY } };
    cols.forEach((col, i) => {
      ws.getColumn(i + 1).width = col.width;
      if (col.fmt) ws.getColumn(i + 1).numFmt = col.fmt;
      const cell = ws.getCell(3, i + 1);
      cell.value = col.head; cell.font = { bold: true, color: { argb: WHITE } }; cell.fill = fill(RED); cell.numFmt = "@";
      cell.alignment = { vertical: "middle", horizontal: col.fmt ? "right" : "left", wrapText: true };
    });
    ws.getRow(3).height = 32;
    return ws;
  };
  const add = (ws: ReturnType<typeof sheet>, rows: Value[][]) => rows.forEach((row) => ws.addRow(row));
  const totals = (ws: ReturnType<typeof sheet>, row: Value[]) => {
    const line = ws.addRow(row);
    line.eachCell((cell) => { cell.font = { bold: true, color: { argb: NAVY } }; cell.fill = fill(SOFT); cell.border = { top: { style: "thin", color: { argb: NAVY } } }; });
  };

  const summary = sheet("CFO Summary", "CFO Management Report", [{ head: "Measure", width: 46 }, { head: "Value", width: 24, fmt: MONEY }, { head: "How it is worked out", width: 84 }], RED);
  const payers = sheet("Payer League", "Payer league table", [
    { head: "Payer", width: 40 }, { head: "Open AR", width: 18, fmt: MONEY }, { head: "AR over 90 days", width: 18, fmt: MONEY }, { head: "Claims billed", width: 11, fmt: "0" },
    { head: "Billed", width: 18, fmt: MONEY }, { head: "Approved", width: 18, fmt: MONEY }, { head: "Cash received", width: 18, fmt: MONEY },
    { head: "Approved on paid claims", width: 18, fmt: MONEY }, { head: "Cash + TDS on paid claims", width: 18, fmt: MONEY }, { head: "Realisation incl. TDS", width: 13, fmt: PCT },
  ]);
  const depts = sheet("Departments", "Billed cohort by department", [
    { head: "Department", width: 40 }, { head: "Claims", width: 10, fmt: "0" }, { head: "Billed", width: 18, fmt: MONEY }, { head: "Approved", width: 18, fmt: MONEY }, { head: "Denied", width: 10, fmt: "0" }, { head: "Denial rate", width: 12, fmt: PCT },
  ]);
  const arWs = sheet("1 Live AR", "Cohort 1 · Live AR as of today (not filtered by period)", [
    { head: "Claim", width: 18 }, { head: "Payer", width: 34 }, { head: "Department", width: 24 }, { head: "Status", width: 18 }, { head: "Aged from", width: 13, fmt: DATE }, { head: "Age (days)", width: 10, fmt: "0" },
    { head: "Approved", width: 17, fmt: MONEY }, { head: "Cash", width: 17, fmt: MONEY }, { head: "TDS", width: 15, fmt: MONEY }, { head: "Adjusted", width: 15, fmt: MONEY }, { head: "Outstanding", width: 17, fmt: MONEY },
  ]);
  add(arWs, lines.ar.map((l, i) => [l.claim, l.payer, l.department, status(l.status), day(l.ageFrom), l.age, l.approved, l.cash, l.tds, l.adjusted, { formula: `MAX(G${i + 4}-H${i + 4}-I${i + 4}-J${i + 4},0)`, result: l.outstanding }]));
  const billedWs = sheet("2 Billed", "Cohort 2 · Claims with a claim date in the period", [
    { head: "Claim", width: 18 }, { head: "Payer", width: 34 }, { head: "Department", width: 24 }, { head: "Status", width: 18 }, { head: "Claim date", width: 13, fmt: DATE },
    { head: "Billed", width: 17, fmt: MONEY }, { head: "Approved", width: 17, fmt: MONEY }, { head: "Decided", width: 10 }, { head: "Denied", width: 10 }, { head: "Clean", width: 10 },
  ]);
  const cleanKnown = billed.cleanRate !== null || billed.clean !== null;
  add(billedWs, lines.billed.map((l) => [l.claim, l.payer, l.department, status(l.status), day(l.claimDate), l.billed, l.approved, yes(l.decided), yes(l.denied), cleanKnown ? yes(l.clean) : "Not available"]));
  const cashWs = sheet("3a Cash Received", "Cohort 3a · Payment entries dated in the period", [
    { head: "Claim", width: 18 }, { head: "Payer", width: 34 }, { head: "Payment date", width: 14, fmt: DATE }, { head: "UTR", width: 28 }, { head: "Cash", width: 17, fmt: MONEY }, { head: "TDS", width: 15, fmt: MONEY },
  ]);
  add(cashWs, lines.cash.map((l) => [l.claim, l.payer, day(l.date), l.utr, l.cash, l.tds]));
  const paidWs = sheet("3b Paid Claims", "Cohort 3b · Settled, closed and short-paid claims with a payment date in the period", [
    { head: "Claim", width: 18 }, { head: "Payer", width: 34 }, { head: "Status", width: 14 }, { head: "Submitted", width: 13, fmt: DATE }, { head: "Paid on", width: 13, fmt: DATE },
    { head: "Approved", width: 17, fmt: MONEY }, { head: "Cash", width: 17, fmt: MONEY }, { head: "TDS", width: 15, fmt: MONEY }, { head: "Adjusted", width: 15, fmt: MONEY }, { head: "Unexplained gap", width: 17, fmt: MONEY }, { head: "Days to pay", width: 11, fmt: "0" },
  ]);
  add(paidWs, lines.settled.map((l, i) => {
    const n = i + 4;
    return [l.claim, l.payer, status(l.status), day(l.submitted), day(l.paidOn), l.approved, l.cash, l.tds, l.adjusted,
      { formula: `ROUND(F${n}-G${n}-H${n}-I${n},2)`, result: l.variance }, l.days === null ? null : { formula: `E${n}-D${n}`, result: l.days }];
  }));
  for (const [ws, n, col] of [[arWs, lines.ar.length, 11], [billedWs, lines.billed.length, 10], [cashWs, lines.cash.length, 6], [paidWs, lines.settled.length, 11]] as const)
    if (n) ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: n + 3, column: col } };

  const range = (name: string, n: number) => (col: string) => `'${name}'!$${col}$4:$${col}$${Math.max(n, 1) + 3}`;
  const A = range("1 Live AR", lines.ar.length), B = range("2 Billed", lines.billed.length), C = range("3a Cash Received", lines.cash.length), P = range("3b Paid Claims", lines.settled.length);

  add(payers, r.payers.map((p, i) => {
    const n = i + 4, k = `$A${n}`;
    return [p.name,
      { formula: `SUMIFS(${A("K")},${A("B")},${k})`, result: p.outstanding },
      { formula: `SUMIFS(${A("K")},${A("B")},${k},${A("F")},">90")`, result: p.over90 },
      { formula: `COUNTIFS(${B("B")},${k})`, result: p.claims },
      { formula: `SUMIFS(${B("F")},${B("B")},${k})`, result: p.billed },
      { formula: `SUMIFS(${B("G")},${B("B")},${k})`, result: p.approved },
      { formula: `SUMIFS(${C("E")},${C("B")},${k})`, result: p.cash },
      { formula: `SUMIFS(${P("F")},${P("B")},${k})`, result: p.paidApproved },
      { formula: `SUMIFS(${P("G")},${P("B")},${k})+SUMIFS(${P("H")},${P("B")},${k})`, result: p.realised },
      { formula: `IFERROR(I${n}/H${n},"")`, result: share(p.realisation) }];
  }));
  const pEnd = Math.max(r.payers.length, 1) + 3;
  const pSum = (col: string, result: number): F => ({ formula: `SUM(${col}4:${col}${pEnd})`, result });
  if (r.payers.length) totals(payers, ["Total", pSum("B", ar.outstanding), pSum("C", ar.over90), pSum("D", billed.count), pSum("E", billed.billed), pSum("F", billed.approved), pSum("G", c.cash),
    pSum("H", c.approved), pSum("I", c.paidCash + c.paidTds), { formula: `IFERROR(I${pEnd + 1}/H${pEnd + 1},"")`, result: share(c.grossRealisation) }]);

  add(depts, billed.departments.map((d, i) => {
    const n = i + 4, k = `$A${n}`;
    return [d.name, { formula: `COUNTIFS(${B("C")},${k})`, result: d.claims }, { formula: `SUMIFS(${B("F")},${B("C")},${k})`, result: d.billed }, { formula: `SUMIFS(${B("G")},${B("C")},${k})`, result: d.approved },
      { formula: `COUNTIFS(${B("C")},${k},${B("I")},"Yes")`, result: d.denied }, { formula: `IFERROR(E${n}/B${n},"")`, result: share(d.denialRate) }];
  }));
  const dEnd = billed.departments.length + 3;
  if (billed.departments.length) totals(depts, ["Total", { formula: `SUM(B4:B${dEnd})`, result: billed.count }, { formula: `SUM(C4:C${dEnd})`, result: billed.billed }, { formula: `SUM(D4:D${dEnd})`, result: billed.approved },
    { formula: `SUM(E4:E${dEnd})`, result: billed.denied }, { formula: `IFERROR(E${dEnd + 1}/B${dEnd + 1},"")`, result: share(billed.denialRate) }]);

  const row = (label: string, value: Value, how: string, fmt?: string) => {
    const line = summary.addRow([label, value, how]);
    line.getCell(1).font = { bold: true, color: { argb: NAVY } }; line.getCell(2).font = { bold: true }; line.getCell(2).alignment = { horizontal: "right" };
    line.getCell(3).font = { color: { argb: GREY } }; line.getCell(3).alignment = { wrapText: true, vertical: "middle" };
    if (fmt) line.getCell(2).numFmt = fmt;
    return line.number;
  };
  const band = (label: string) => {
    const line = summary.addRow([label]);
    summary.mergeCells(line.number, 1, line.number, 3);
    line.getCell(1).font = { bold: true, size: 12, color: { argb: NAVY } }; line.getCell(1).fill = fill(SOFT); line.height = 22;
  };
  band("1 · Live AR — as of today");
  const rAr = row("Open AR", { formula: `SUM(${A("K")})`, result: ar.outstanding }, "Approved less cash, TDS and adjustments on claims still with the payer");
  AGEING_BUCKETS.forEach(([lo, hi], i) => {
    const b = ar.ageing[i];
    row(`   ${b?.label ?? ""} days`, { formula: `SUMIFS(${A("K")},${A("F")},">=${lo}"${Number.isFinite(hi) ? `,${A("F")},"<=${hi}"` : ""})`, result: b?.amount ?? 0 }, "Age from submission date, or claim date when no submission date is recorded");
  });
  row("High-value AR", { formula: `SUMIFS(${A("K")},${A("K")},">${HIGH_TICKET}")`, result: ar.highTicket }, `Open claims above ${inr(HIGH_TICKET)}`);
  row("Billed value awaiting a decision", ar.undecidedBilled, `${ar.undecidedCount} claims with the payer and no approved amount yet; not part of open AR`);
  row("Open payer queries", ar.openQueries ?? "Not available", ar.openQueries === null ? "Your role cannot view payer queries" : `${ar.overdueQueries ?? 0} past their reply deadline`, "0");
  band("2 · Billed cohort — claim date in the period");
  const rCount = row("Claims submitted", { formula: `COUNTA(${B("A")})`, result: billed.count }, "Excludes drafts and claims not yet sent", "0");
  const rBilled = row("Billed", { formula: `SUM(${B("F")})`, result: billed.billed }, "Total billed on those claims");
  row("Approved so far", { formula: `SUM(${B("G")})`, result: billed.approved }, "Recent claims may still be waiting for a decision");
  const rDenied = row("Claims denied", { formula: `COUNTIFS(${B("I")},"Yes")`, result: billed.denied }, "Denied now, or with a recorded denial", "0");
  row("Denial rate", { formula: `IFERROR(B${rDenied}/B${rCount},"")`, result: share(billed.denialRate) }, "Claims denied / claims submitted", PCT);
  row("Clean claim rate", cleanKnown ? { formula: `IFERROR(COUNTIFS(${B("J")},"Yes")/COUNTIFS(${B("H")},"Yes"),"")`, result: share(billed.cleanRate) } : "Not available", "Decided claims with no recorded query, denial or appeal / all decided claims", PCT);
  band("3 · Collected cohort — payment date in the period");
  const rCash = row("Cash received", { formula: `SUM(${C("E")})`, result: c.cash }, "Payment entries dated in the period");
  row("TDS deducted", { formula: `SUM(${C("F")})`, result: c.tds }, "Tax credit on the same payment entries; not cash");
  const rAppr = row("Approved on paid claims", { formula: `SUM(${P("F")})`, result: c.approved }, `${c.settledCount} settled, closed or short-paid claims with a payment date in the period`);
  const rPaid = row("Cash on paid claims", { formula: `SUM(${P("G")})`, result: c.paidCash }, "All cash recorded on those claims");
  const rTds = row("TDS on paid claims", { formula: `SUM(${P("H")})`, result: c.paidTds }, "All TDS recorded on those claims");
  row("Cash realisation", { formula: `IFERROR(B${rPaid}/B${rAppr},"")`, result: share(c.cashRealisation) }, "Cash / approved, on paid claims", PCT);
  row("Realisation incl. TDS", { formula: `IFERROR((B${rPaid}+B${rTds})/B${rAppr},"")`, result: share(c.grossRealisation) }, "(Cash + TDS) / approved, on paid claims", PCT);
  const rAdj = row("Agreed adjustments", { formula: `SUM(${P("I")})`, result: c.adjusted }, "Discounts, patient share and write-offs already recorded");
  const rLeak = row("Unexplained shortfall (leakage)", { formula: `SUMIFS(${P("J")},${P("J")},">0")`, result: c.leakage }, "Approved less cash, TDS and adjustments, where positive");
  const rExcess = row("Paid above approved", { formula: `-SUMIFS(${P("J")},${P("J")},"<0")`, result: c.excess }, "Shown separately so it never hides a shortfall");
  row("Average days to pay", c.averageDays === null ? "Not available" : { formula: `IFERROR(AVERAGE(${P("K")}),"")`, result: c.averageDays }, `${c.daysSample} fully settled claims with both dates`, "0.0");
  row("Cash without a payment entry", c.unpostedCash, `${c.unpostedCount} claims paid in the period; not included in cash received`);
  row("Unallocated bank credits", c.unallocatedBank ?? "Not available", c.unallocatedBank === null ? "Your role cannot view bank reconciliation" : "Bank credits in the period not matched to claims; not included in cash received");
  band("Cross-checks — every line should say OK");
  const check = (label: string, difference: string, how: string) => row(label, { formula: `IF(ABS(${difference})<0.01,"OK","CHECK")`, result: "OK" }, how);
  const ends = r.payers.length ? pEnd + 1 : 4;
  check("Ageing adds up to open AR", `SUM(B${rAr + 1}:B${rAr + AGEING_BUCKETS.length})-B${rAr}`, "Five age groups less open AR");
  check("Payer AR adds up to open AR", `'Payer League'!B${ends}-B${rAr}`, "Payer League total less open AR");
  check("Payer billed adds up to billed", `'Payer League'!E${ends}-B${rBilled}`, "Payer League total less billed");
  check("Payer cash adds up to cash received", `'Payer League'!G${ends}-B${rCash}`, "Payer League total less cash received");
  check("Paid claims balance", `B${rAppr}-B${rPaid}-B${rTds}-B${rAdj}-B${rLeak}+B${rExcess}`, "Approved = cash + TDS + adjustments + shortfall − excess");
  band("Read before quoting these figures");
  for (const note of cfoNotes(r, inr)) {
    const line = summary.addRow([note]);
    summary.mergeCells(line.number, 1, line.number, 3);
    line.getCell(1).alignment = { wrapText: true, vertical: "top" }; line.height = note.length > 150 ? 32 : 18;
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
