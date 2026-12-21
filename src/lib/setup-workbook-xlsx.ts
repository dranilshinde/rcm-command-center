// Builds the styled template (exceljs) and reads an upload back into plain grids (xlsx). Both load on demand.
import { HINT_MARK, SETUP_SHEETS, payerLabel, sheetKeyOf, type Cell, type Grid, type Refs, type SheetKey } from "./setup-workbook";

const RED = "FFC8102E", NAVY = "FF1A2A5E", WHITE = "FFFFFFFF", SOFT = "FFF6F7FB", INK = "FF1F2937", GREY = "FF6B7280";
const FIRST_DATA_ROW = 5, LAST_DATA_ROW = 504;
const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
const edge = { style: "thin" as const, color: { argb: "FFD5D9E2" } };
const box = { top: edge, left: edge, bottom: edge, right: edge };

export async function buildSetupTemplate(refs: Refs, hospitalName: string): Promise<Uint8Array> {
  const mod = await import("exceljs");
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = "RCM Buddy";

  const guide = wb.addWorksheet("📖 Start Here", { properties: { tabColor: { argb: NAVY } }, views: [{ showGridLines: false }] });
  guide.getColumn(1).width = 4; guide.getColumn(2).width = 30; guide.getColumn(3).width = 92;
  const lines: [string, string, "title" | "sub" | "step" | "note"][] = [
    ["RCM Buddy · Hospital Setup Workbook", "", "title"],
    [hospitalName ? `Prepared for ${hospitalName}` : "Fill once, upload once.", "", "sub"],
    ["", "", "note"],
    ["1️⃣  Fill the sheets", "Go through the coloured tabs at the bottom, left to right. Fill only what you have — any sheet can stay empty.", "step"],
    ["2️⃣  Follow the colours", "🔴 Red heading = must be filled.   🔵 Navy heading = optional.   ↳ The grey row under each heading is a hint — type below it.", "step"],
    ["3️⃣  Use the dropdowns", "Payer, Status, Step, Unit and Role cells have a ▼ list. Pick from it so the name matches exactly.", "step"],
    ["4️⃣  Dates", "Type dates as DD-MM-YYYY, for example 31-03-2027.", "step"],
    ["5️⃣  Upload", "In RCM Buddy open Setup Workbook → Upload. You see a check of every row first; nothing is saved until you press Save.", "step"],
    ["", "", "note"],
    ["🏥 Hospital", "Name, city, state, beds and ROHINI ID.", "step"],
    ["🤝 Payer Contracts", "Empanelment and MOU dates per insurer/TPA. Drives the 90/60/30-day expiry alerts.", "step"],
    ["📇 Payer Contacts", "The escalation ladder — who to call at each payer, level 1 to 6.", "step"],
    ["⚖️ Contest Limits", "The smallest shortfall worth contesting, for the hospital and for individual payers.", "step"],
    ["⏱️ Time Targets", "How fast claims should be submitted, queries answered and payments received.", "step"],
    ["👥 Team", "Staff to invite and the role each one gets.", "step"],
    ["", "", "note"],
    ["✅ Safe to re-upload", "Uploading again updates matching rows instead of creating duplicates. Rows you leave out are not deleted.", "step"],
    ["🔒 Privacy", "Do not enter patient names or claim details here. This workbook is for hospital settings only.", "step"],
    ["📚 Lists", "The last tab holds the payer and role names used by the dropdowns. Please do not edit it.", "step"],
  ];
  lines.forEach(([a, b, kind], i) => {
    const r = guide.getRow(i + 2);
    const ca = r.getCell(2), cb = r.getCell(3);
    ca.value = a; cb.value = b;
    if (kind === "title") { guide.mergeCells(i + 2, 2, i + 2, 3); ca.font = { bold: true, size: 20, color: { argb: WHITE } }; ca.fill = fill(NAVY); ca.alignment = { vertical: "middle", indent: 1 }; r.height = 44; }
    else if (kind === "sub") { guide.mergeCells(i + 2, 2, i + 2, 3); ca.font = { bold: true, size: 12, color: { argb: WHITE } }; ca.fill = fill(RED); ca.alignment = { vertical: "middle", indent: 1 }; r.height = 24; }
    else if (kind === "step") {
      ca.font = { bold: true, size: 12, color: { argb: NAVY } }; cb.font = { size: 11, color: { argb: INK } };
      ca.fill = fill(SOFT); cb.fill = fill(SOFT); ca.border = box; cb.border = box;
      ca.alignment = { vertical: "middle", indent: 1 }; cb.alignment = { vertical: "middle", wrapText: true, indent: 1 }; r.height = 34;
    }
  });

  const payers = refs.payers.map(payerLabel);
  const roles = refs.roles.map((r) => r.name);
  const listRef = (col: string, n: number) => (n ? [`Lists!$${col}$2:$${col}$${n + 1}`] : null);

  for (const def of SETUP_SHEETS) {
    const ws = wb.addWorksheet(def.name, { properties: { tabColor: { argb: `FF${def.tab}` } }, views: [{ state: "frozen", ySplit: 4, showGridLines: false }] });
    const n = def.cols.length;
    ws.mergeCells(1, 1, 1, n); ws.mergeCells(2, 1, 2, n);
    const title = ws.getCell(1, 1);
    title.value = def.title; title.font = { bold: true, size: 16, color: { argb: WHITE } }; title.fill = fill(NAVY); title.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(1).height = 34;
    const intro = ws.getCell(2, 1);
    intro.value = `${def.intro}   🔴 must fill · 🔵 optional`; intro.font = { size: 11, color: { argb: INK } }; intro.fill = fill(SOFT); intro.alignment = { vertical: "middle", wrapText: true, indent: 1 };
    ws.getRow(2).height = 30; ws.getRow(3).height = 26; ws.getRow(4).height = 22;
    def.cols.forEach((c, i) => {
      const col = i + 1;
      ws.getColumn(col).width = c.width;
      const head = ws.getCell(3, col);
      head.value = c.required ? `${c.label} *` : c.label;
      head.font = { bold: true, size: 11, color: { argb: WHITE } }; head.fill = fill(c.required ? RED : NAVY);
      head.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; head.border = box;
      const hint = ws.getCell(4, col);
      hint.value = `${HINT_MARK} ${c.hint}`; hint.font = { italic: true, size: 9, color: { argb: GREY } }; hint.fill = fill(SOFT);
      hint.alignment = { vertical: "middle", wrapText: true }; hint.border = box;
      const last = def.maxRows === 1 ? FIRST_DATA_ROW : LAST_DATA_ROW;
      const formulae = c.list === "payer" ? listRef("A", payers.length) : c.list === "role" ? listRef("C", roles.length) : c.list ? [`"${c.list.join(",")}"`] : null;
      for (let r = FIRST_DATA_ROW; r <= last; r++) {
        const cell = ws.getCell(r, col);
        if (r < FIRST_DATA_ROW + 40) cell.border = box;
        if (c.date) cell.numFmt = "dd-mm-yyyy";
        if (formulae) cell.dataValidation = { type: "list", allowBlank: true, formulae, showErrorMessage: true, errorStyle: "warning", errorTitle: "Not in the list", error: "Please pick a value from the dropdown." };
      }
    });
    if (def.key === "hospital" && hospitalName) ws.getCell(FIRST_DATA_ROW, 1).value = hospitalName;
  }

  const lists = wb.addWorksheet("Lists", { properties: { tabColor: { argb: "FF9CA3AF" } } });
  lists.getColumn(1).width = 46; lists.getColumn(3).width = 28;
  for (const [col, label, values] of [[1, "Payers (do not edit)", payers], [3, "Roles (do not edit)", roles]] as const) {
    const head = lists.getCell(1, col);
    head.value = label; head.font = { bold: true, color: { argb: WHITE } }; head.fill = fill(NAVY);
    values.forEach((v, i) => { lists.getCell(i + 2, col).value = v; });
  }

  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Reads every recognised sheet as a plain grid; dates stay as Excel serial numbers so the result is identical everywhere. */
export async function readSetupWorkbook(file: ArrayBuffer | Uint8Array): Promise<Partial<Record<SheetKey, Grid>>> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(file, { type: "array", cellDates: false });
  const out: Partial<Record<SheetKey, Grid>> = {};
  for (const name of wb.SheetNames) {
    const key = sheetKeyOf(name);
    const ws = wb.Sheets[name];
    if (!key || !ws) continue;
    if (out[key]) throw new Error("Two sheets use the same setup section. Keep only one sheet for each section.");
    const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, raw: true, blankrows: true });
    if (raw.length > 620) throw new Error(`${name} has too many rows. Keep each settings sheet to 500 rows and Team to 200.`);
    out[key] = raw.map((r) => (Array.isArray(r) ? r : []).slice(0, 20).map((c): Cell =>
      typeof c === "number" || typeof c === "boolean" ? c : c === null || c === undefined ? null : String(c).slice(0, 2100)));
  }
  return out;
}
