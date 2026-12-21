import { describe, expect, it } from "vitest";
import { SETUP_SHEETS, parseSetupWorkbook, readDate, type Cell, type Grid, type Refs, type SheetKey } from "../setup-workbook";
import { buildSetupTemplate, readSetupWorkbook } from "../setup-workbook-xlsx";
const refs: Refs = { payers: [{ id: "11111111-1111-4111-8111-111111111111", name: "Test TPA", kind: "tpa" }, { id: "22222222-2222-4222-8222-222222222222", name: "Test Insurer", kind: "insurer" }], roles: [{ key: "hospital_admin", name: "Hospital Admin" }, { key: "rcm_executive", name: "RCM Executive" }] };
function grid(key: SheetKey, ...rows: Record<string, Cell>[]): Grid {
  const def = SETUP_SHEETS.find((s) => s.key === key)!;
  return [[def.title], [def.intro], def.cols.map((c) => `${c.label}${c.required ? " *" : ""}`), def.cols.map((c) => `↳ ${c.hint}`), ...rows.map((r) => def.cols.map((c) => r[c.key] ?? null))];
}
describe("setup workbook", () => {
  it("reads Indian and Excel dates, but rejects an impossible day", () => {
    expect(readDate("31-03-2027")).toBe("2027-03-31");
    expect(readDate("2027-03-31")).toBe("2027-03-31");
    expect(readDate(46022)).toBe("2025-12-31");
    expect(readDate("31/02/2027")).toBe("");
  });
  it("converts six valid sheets into one hospital payload and a separate invitation list", () => {
    const r = parseSetupWorkbook({
      hospital: grid("hospital", { name: "Test Hospital", bed_count: 150 }),
      contracts: grid("contracts", { payer: "TPA · Test TPA", expiry_date: "31-03-2027", status: "Under renewal" }),
      contacts: grid("contacts", { payer: "TPA · Test TPA", level: 1, name: "Meera Nair", email: "meera@example.test" }),
      limits: grid("limits", { min_amount: 1800, exclude_copay: "Yes", reply_days: 20 }),
      targets: grid("targets", { process: "Submit claim after discharge", target: 3, unit: "Days" }),
      team: grid("team", { full_name: "Rahul Deshmukh", email: "Rahul@example.test", role: "RCM Executive" }),
    }, refs);
    expect(r.issues).toEqual([]); expect(r.total).toBe(6);
    expect(r.payload.profile).toEqual({ name: "Test Hospital", bed_count: 150 });
    expect(r.payload.contracts[0]).toMatchObject({ tpa_id: refs.payers[0]?.id, insurer_id: null, expiry_date: "2027-03-31", status: "under_renewal" });
    expect(r.payload.targets[0]).toMatchObject({ process: "submission", target_hours: 72, insurer_id: null, tpa_id: null });
    expect(r.payload.limits[0]).toMatchObject({ min_amount: 1800, exclude_copay: true, reply_days: 20 });
    expect(r.team[0]).toEqual({ full_name: "Rahul Deshmukh", email: "rahul@example.test", roleKey: "rcm_executive" });
    expect(r.payload).not.toHaveProperty("team");
  });
  it("reports sheet and Excel row for an unknown payer, missing date and invalid threshold", () => {
    const r = parseSetupWorkbook({ contracts: grid("contracts", { payer: "Unknown" }), limits: grid("limits", { min_amount: -1 }) }, refs);
    expect(r.issues.map((i) => i.row)).toEqual([5, 5, 5]);
    expect(r.issues.some((i) => i.message.includes("Unknown"))).toBe(true);
    expect(r.issues.some((i) => i.message.includes("Expiry date is required"))).toBe(true);
    expect(r.payload.contracts).toEqual([]); expect(r.payload.limits).toEqual([]);
  });
  it("refuses ambiguous payer names and duplicated payer rows", () => {
    const ambiguous: Refs = { ...refs, payers: [...refs.payers, { id: "33333333-3333-4333-8333-333333333333", name: "Test TPA", kind: "insurer" }] };
    expect(parseSetupWorkbook({ contracts: grid("contracts", { payer: "Test TPA", expiry_date: "31-03-2027" }) }, ambiguous).issues[0]?.message).toContain("both a TPA and an insurer");
    expect(parseSetupWorkbook({ limits: grid("limits", { payer: "TPA · Test TPA", min_amount: 1000 }, { payer: "TPA · Test TPA", min_amount: 2000 }) }, refs).issues[0]?.message).toContain("more than once");
  });
  it("does not allow platform roles through the Team sheet", () => {
    const r = parseSetupWorkbook({ team: grid("team", { full_name: "Test Person", email: "person@example.test", role: "Super Admin" }) }, refs);
    expect(r.issues[0]?.message).toContain("not a hospital role"); expect(r.team).toEqual([]);
  });
  it("keeps blank optional sheets empty, enforces one hospital and validates date ordering", () => {
    expect(parseSetupWorkbook({}, refs).total).toBe(0);
    const r = parseSetupWorkbook({ hospital: grid("hospital", { city: "Pune" }, { city: "Mumbai" }), contracts: grid("contracts", { payer: "TPA · Test TPA", start_date: "01-04-2027", expiry_date: "31-03-2027" }) }, refs);
    expect(r.issues.some((i) => i.message.includes("Only one"))).toBe(true);
    expect(r.issues.some((i) => i.message.includes("after the expiry"))).toBe(true);
  });
  it("enforces target units, positive time targets and 1–180-day contest reply settings", () => {
    const r = parseSetupWorkbook({ targets: grid("targets", { process: "submission", target: 0, unit: "Weeks" }), limits: grid("limits", { min_amount: 1500, reply_days: 181 }) }, refs);
    expect(r.payload.targets).toEqual([]); expect(r.payload.limits).toEqual([]); expect(r.issues).toHaveLength(3);
  });
  it("rejects duplicate team emails and bad email addresses", () => {
    const r = parseSetupWorkbook({ team: grid("team", { full_name: "One", email: "one@example.test", role: "Hospital Admin" }, { full_name: "Two", email: "ONE@example.test", role: "RCM Executive" }, { full_name: "Three", email: "not-an-email", role: "RCM Executive" }) }, refs);
    expect(r.issues).toHaveLength(2); expect(r.team).toHaveLength(1);
  });
  it("produces a real workbook with required headings, dropdowns, hints and frozen rows, then reads it back", async () => {
    const bytes = await buildSetupTemplate(refs, "Test Hospital");
    expect(bytes.length).toBeGreaterThan(10_000);
    const ExcelJS = await import("exceljs");
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bytes as never);
    expect(wb.worksheets).toHaveLength(8);
    const contracts = wb.getWorksheet("🤝 Payer Contracts")!;
    expect(contracts.getCell("A3").value).toBe("Payer *");
    expect(contracts.getCell("A5").dataValidation.formulae).toEqual(["Lists!$A$2:$A$3"]);
    expect(contracts.views[0]).toMatchObject({ state: "frozen", ySplit: 4 });
    const grids = await readSetupWorkbook(bytes);
    const r = parseSetupWorkbook(grids, refs);
    expect(r.issues).toEqual([]); expect(r.total).toBe(1); expect(r.payload.profile).toEqual({ name: "Test Hospital" });
  });
});
