// One workbook sets a hospital up: profile, payer contracts, payer contacts, contest limits, time targets, team.
// Pure and shared: the browser previews with it and the server re-checks with it before anything is saved.
import { CONTRACT_STATUS } from "./payer-governance";

export type Cell = string | number | boolean | null;
export type Grid = Cell[][];
export type SheetKey = "hospital" | "contracts" | "contacts" | "limits" | "targets" | "team";
export type Payer = { id: string; name: string; kind: "tpa" | "insurer" };
export type Role = { key: string; name: string };
export type Refs = { payers: Payer[]; roles: Role[] };
export type Col = {
  key: string; label: string; hint: string; width: number; required?: boolean;
  list?: "payer" | "role" | readonly string[]; date?: boolean;
};
export type SheetDef = { key: SheetKey; name: string; match: string; title: string; intro: string; tab: string; cols: Col[]; maxRows: number };
export type Issue = { sheet: string; row: number; message: string };

export const HINT_MARK = "↳";
export const PROCESS_LABEL: Record<string, string> = {
  submission: "Submit claim after discharge", query_response: "Reply to payer query",
  payment: "Payment after approval", settlement: "Settlement after submission",
};
export const payerLabel = (p: Payer) => `${p.kind === "tpa" ? "TPA" : "Insurer"} · ${p.name}`;
const PAYER_HINT = "Pick from the dropdown";
const BLANK_PAYER = "Leave blank for the whole hospital";

export const SETUP_SHEETS: SheetDef[] = [
  {
    key: "hospital", name: "🏥 Hospital", match: "hospital", tab: "C8102E", maxRows: 1,
    title: "🏥 Hospital profile", intro: "One row only. Leave a cell blank to keep what is already saved.",
    cols: [
      { key: "name", label: "Hospital name", hint: "e.g. Aster Prime Hospital", width: 34 },
      { key: "city", label: "City", hint: "e.g. Pune", width: 20 },
      { key: "state", label: "State", hint: "e.g. Maharashtra", width: 22 },
      { key: "bed_count", label: "Number of beds", hint: "Whole number, e.g. 150", width: 18 },
      { key: "rohini_id", label: "ROHINI ID", hint: "13-digit ID, if you have one", width: 24 },
    ],
  },
  {
    key: "contracts", name: "🤝 Payer Contracts", match: "contract", tab: "1A2A5E", maxRows: 500,
    title: "🤝 Payer contracts & empanelment", intro: "One row per insurer or TPA you are empanelled with. A payer already saved is updated, not duplicated.",
    cols: [
      { key: "payer", label: "Payer", hint: PAYER_HINT, width: 38, required: true, list: "payer" },
      { key: "reference_no", label: "Agreement number", hint: "e.g. MOU/2026/114", width: 22 },
      { key: "start_date", label: "Start date", hint: "DD-MM-YYYY", width: 15, date: true },
      { key: "expiry_date", label: "Expiry date", hint: "DD-MM-YYYY · alerts at 90/60/30 days", width: 20, required: true, date: true },
      { key: "tariff_review_date", label: "Rate review date", hint: "DD-MM-YYYY", width: 18, date: true },
      { key: "notice_days", label: "Notice days", hint: "0–365 · blank = 30", width: 14 },
      { key: "cashless_tier", label: "Cashless tier", hint: "e.g. PPN, Network A", width: 20 },
      { key: "settlement_days", label: "Agreed payment days", hint: "1–365, e.g. 30", width: 20 },
      { key: "status", label: "Status", hint: "Blank = Active", width: 18, list: Object.values(CONTRACT_STATUS) },
      { key: "notes", label: "Notes", hint: "Anything the team should know", width: 40 },
    ],
  },
  {
    key: "contacts", name: "📇 Payer Contacts", match: "contact", tab: "0F766E", maxRows: 500,
    title: "📇 Payer contacts & escalation ladder", intro: "Who to call at each payer. Level 1 is the first desk; higher levels are for escalation.",
    cols: [
      { key: "payer", label: "Payer", hint: PAYER_HINT, width: 38, required: true, list: "payer" },
      { key: "level", label: "Escalation level", hint: "1 (first contact) to 6", width: 18, required: true, list: ["1", "2", "3", "4", "5", "6"] },
      { key: "name", label: "Contact name", hint: "e.g. Meera Nair", width: 26, required: true },
      { key: "designation", label: "Designation", hint: "e.g. Claims Manager", width: 24 },
      { key: "email", label: "Email", hint: "name@payer.com", width: 30 },
      { key: "phone", label: "Phone", hint: "e.g. 9876543210", width: 18 },
      { key: "location", label: "Location", hint: "e.g. Mumbai", width: 18 },
    ],
  },
  {
    key: "limits", name: "⚖️ Contest Limits", match: "limit", tab: "B45309", maxRows: 500,
    title: "⚖️ Short-payment contest limits", intro: "Shortfalls at or above the limit go to the Short-Payment Desk. A payer's own limit beats the hospital's.",
    cols: [
      { key: "payer", label: "Payer", hint: BLANK_PAYER, width: 38, list: "payer" },
      { key: "min_amount", label: "Minimum amount (₹)", hint: "e.g. 1500", width: 22, required: true },
      { key: "exclude_copay", label: "Leave out co-pay", hint: "Yes or No", width: 18, list: ["Yes", "No"] },
      { key: "reply_days", label: "Days to wait for reply", hint: "1–180 · blank = 15", width: 22 },
    ],
  },
  {
    key: "targets", name: "⏱️ Time Targets", match: "target", tab: "6D28D9", maxRows: 500,
    title: "⏱️ Time targets (SLA)", intro: "How quickly each step should happen. A payer's own target beats the hospital's.",
    cols: [
      { key: "process", label: "Step", hint: PAYER_HINT, width: 34, required: true, list: Object.values(PROCESS_LABEL) },
      { key: "payer", label: "Payer", hint: BLANK_PAYER, width: 38, list: "payer" },
      { key: "target", label: "Target", hint: "Whole number, e.g. 3", width: 12, required: true },
      { key: "unit", label: "Unit", hint: "Hours or Days · blank = Hours", width: 24, list: ["Hours", "Days"] },
      { key: "description", label: "Note", hint: "Optional", width: 36 },
    ],
  },
  {
    key: "team", name: "👥 Team", match: "team", tab: "2563EB", maxRows: 200,
    title: "👥 Team members", intro: "People who will use RCM Buddy at this hospital. Invitations are emailed only if you tick the box when uploading.",
    cols: [
      { key: "full_name", label: "Full name", hint: "e.g. Rahul Deshmukh", width: 28, required: true },
      { key: "email", label: "Work email", hint: "name@hospital.com", width: 32, required: true },
      { key: "role", label: "Role", hint: PAYER_HINT, width: 24, required: true, list: "role" },
    ],
  },
];

const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const blank = (v: Cell | undefined) => v === null || v === undefined || String(v).trim() === "";
export const sheetKeyOf = (name: string): SheetKey | null => SETUP_SHEETS.find((s) => norm(name).includes(s.match))?.key ?? null;

const text = (v: Cell | undefined) => (blank(v) ? null : String(v).trim());
function whole(v: Cell | undefined) {
  if (blank(v)) return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[,₹\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}
const pad = (n: number) => String(n).padStart(2, "0");
/** Accepts an Excel date serial, DD-MM-YYYY (also / or .) or YYYY-MM-DD. Returns ISO, null when blank, "" when unreadable. */
export function readDate(v: Cell | undefined): string | null {
  if (blank(v)) return null;
  if (typeof v === "number") {
    if (v < 20_000 || v > 80_000) return "";
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86_400_000).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  const [y, m, d] = dmy ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])] : ymd ? [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])] : [0, 0, 0];
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (!y || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return "";
  return `${y}-${pad(m)}-${pad(d)}`;
}

type Row = { row: number; v: Record<string, Cell> };
function readRows(def: SheetDef, grid: Grid, issues: Issue[]): Row[] {
  const first = norm(def.cols[0]?.label);
  const head = grid.slice(0, 12).findIndex((r) => norm(r?.[0]) === first);
  if (head < 0) { issues.push({ sheet: def.name, row: 1, message: `The "${def.cols[0]?.label}" heading row is missing. Download a fresh template.` }); return []; }
  const headers = (grid[head] ?? []).map(norm);
  const at = new Map<string, number>();
  for (const c of def.cols) {
    const i = headers.indexOf(norm(c.label));
    if (i >= 0) at.set(c.key, i);
    else if (c.required) issues.push({ sheet: def.name, row: head + 1, message: `The "${c.label}" column is missing.` });
  }
  const out: Row[] = [];
  for (let i = head + 1; i < grid.length; i++) {
    const cells = grid[i] ?? [];
    if (cells.every(blank) || String(cells.find((c) => !blank(c)) ?? "").trim().startsWith(HINT_MARK)) continue;
    const v: Record<string, Cell> = {};
    for (const [k, idx] of at) v[k] = cells[idx] ?? null;
    if (Object.values(v).every(blank)) continue;
    out.push({ row: i + 1, v });
  }
  if (out.length > def.maxRows) {
    issues.push({ sheet: def.name, row: out[def.maxRows]?.row ?? 1, message: def.maxRows === 1 ? "Only one hospital row is allowed." : `Too many rows — keep this sheet to ${def.maxRows}.` });
    return out.slice(0, def.maxRows);
  }
  return out;
}

export type SetupPayload = {
  profile?: { name?: string; city?: string; state?: string; bed_count?: number; rohini_id?: string };
  contracts: { insurer_id: string | null; tpa_id: string | null; reference_no: string | null; start_date: string | null; expiry_date: string; tariff_review_date: string | null; notice_days: number | null; cashless_tier: string | null; settlement_days: number | null; status: string | null; notes: string | null }[];
  contacts: { insurer_id: string | null; tpa_id: string | null; level: number; name: string; designation: string | null; email: string | null; phone: string | null; location: string | null }[];
  limits: { insurer_id: string | null; tpa_id: string | null; min_amount: number; exclude_copay: boolean | null; reply_days: number | null }[];
  targets: { process: string; insurer_id: string | null; tpa_id: string | null; target_hours: number; description: string | null }[];
};
export type TeamRow = { full_name: string; email: string; roleKey: string };
export type SetupResult = { payload: SetupPayload; team: TeamRow[]; issues: Issue[]; counts: Record<SheetKey, number>; total: number };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function parseSetupWorkbook(sheets: Partial<Record<SheetKey, Grid>>, refs: Refs): SetupResult {
  const issues: Issue[] = [];
  const rows = {} as Record<SheetKey, Row[]>;
  for (const def of SETUP_SHEETS) rows[def.key] = sheets[def.key] ? readRows(def, sheets[def.key] ?? [], issues) : [];
  const name = (k: SheetKey) => SETUP_SHEETS.find((s) => s.key === k)?.name ?? k;

  const byLabel = new Map(refs.payers.map((p) => [norm(payerLabel(p)), p]));
  function payerOf(sheet: SheetKey, r: Row, required: boolean): { insurer_id: string | null; tpa_id: string | null; key: string } | null {
    const raw = text(r.v["payer"]);
    const bad = (message: string) => { issues.push({ sheet: name(sheet), row: r.row, message }); return null; };
    if (!raw) return required ? bad("Choose a payer.") : { insurer_id: null, tpa_id: null, key: "hospital" };
    let p = byLabel.get(norm(raw));
    if (!p) {
      const hits = refs.payers.filter((x) => norm(x.name) === norm(raw));
      if (hits.length > 1) return bad(`"${raw}" is both a TPA and an insurer. Pick it from the dropdown.`);
      p = hits[0];
    }
    if (!p) return bad(`Payer "${raw}" is not in the payer list. Pick it from the dropdown or add it under Payers & TPAs first.`);
    return { insurer_id: p.kind === "insurer" ? p.id : null, tpa_id: p.kind === "tpa" ? p.id : null, key: p.id };
  }
  function num(sheet: SheetKey, r: Row, key: string, label: string, min: number, max: number, opts: { required?: boolean; integer?: boolean } = {}) {
    const n = whole(r.v[key]);
    if (n === null) { if (opts.required) issues.push({ sheet: name(sheet), row: r.row, message: `${label} is required.` }); return null; }
    if (Number.isNaN(n) || n < min || n > max || (opts.integer !== false && !Number.isInteger(n))) {
      issues.push({ sheet: name(sheet), row: r.row, message: `${label} must be a ${opts.integer === false ? "" : "whole "}number from ${min.toLocaleString("en-IN")} to ${max.toLocaleString("en-IN")}.` });
      return null;
    }
    return n;
  }
  function str(sheet: SheetKey, r: Row, key: string, label: string, max: number, required = false) {
    const s = text(r.v[key]);
    if (!s) { if (required) issues.push({ sheet: name(sheet), row: r.row, message: `${label} is required.` }); return null; }
    if (s.length > max) { issues.push({ sheet: name(sheet), row: r.row, message: `${label} is too long (${max} characters at most).` }); return null; }
    return s;
  }
  function date(sheet: SheetKey, r: Row, key: string, label: string, required = false) {
    const d = readDate(r.v[key]);
    if (d === null) { if (required) issues.push({ sheet: name(sheet), row: r.row, message: `${label} is required.` }); return null; }
    if (d === "") { issues.push({ sheet: name(sheet), row: r.row, message: `${label} is not a date. Use DD-MM-YYYY.` }); return null; }
    return d;
  }
  const once = (seen: Set<string>, key: string, sheet: SheetKey, r: Row, what: string) => {
    if (seen.has(key)) { issues.push({ sheet: name(sheet), row: r.row, message: `${what} appears more than once on this sheet.` }); return false; }
    seen.add(key); return true;
  };
  const errorsBefore = () => issues.length;

  const payload: SetupPayload = { contracts: [], contacts: [], limits: [], targets: [] };

  const h = rows.hospital[0];
  if (h) {
    const profile: NonNullable<SetupPayload["profile"]> = {};
    const hn = str("hospital", h, "name", "Hospital name", 160); if (hn) profile.name = hn;
    const city = str("hospital", h, "city", "City", 80); if (city) profile.city = city;
    const state = str("hospital", h, "state", "State", 80); if (state) profile.state = state;
    const beds = num("hospital", h, "bed_count", "Number of beds", 1, 20_000); if (beds !== null) profile.bed_count = beds;
    const rohini = str("hospital", h, "rohini_id", "ROHINI ID", 40); if (rohini) profile.rohini_id = rohini;
    if (Object.keys(profile).length) payload.profile = profile;
  }

  const statusByLabel = new Map(Object.entries(CONTRACT_STATUS).map(([k, l]) => [norm(l), k]));
  let seen = new Set<string>();
  for (const r of rows.contracts) {
    const start = errorsBefore();
    const p = payerOf("contracts", r, true);
    const expiry = date("contracts", r, "expiry_date", "Expiry date", true);
    const begin = date("contracts", r, "start_date", "Start date");
    const review = date("contracts", r, "tariff_review_date", "Rate review date");
    const notice = num("contracts", r, "notice_days", "Notice days", 0, 365);
    const pay = num("contracts", r, "settlement_days", "Agreed payment days", 1, 365);
    const ref = str("contracts", r, "reference_no", "Agreement number", 80);
    const tier = str("contracts", r, "cashless_tier", "Cashless tier", 80);
    const notes = str("contracts", r, "notes", "Notes", 2000);
    const st = text(r.v["status"]);
    const status = st ? statusByLabel.get(norm(st)) ?? (norm(st) in Object.fromEntries(Object.keys(CONTRACT_STATUS).map((k) => [norm(k), 1])) ? Object.keys(CONTRACT_STATUS).find((k) => norm(k) === norm(st)) : undefined) : null;
    if (st && !status) issues.push({ sheet: name("contracts"), row: r.row, message: `Status "${st}" is not one of: ${Object.values(CONTRACT_STATUS).join(", ")}.` });
    if (begin && expiry && begin > expiry) issues.push({ sheet: name("contracts"), row: r.row, message: "Start date is after the expiry date." });
    if (p) once(seen, p.key, "contracts", r, "This payer");
    if (issues.length === start && p && expiry)
      payload.contracts.push({ insurer_id: p.insurer_id, tpa_id: p.tpa_id, reference_no: ref, start_date: begin, expiry_date: expiry, tariff_review_date: review, notice_days: notice, cashless_tier: tier, settlement_days: pay, status: status ?? null, notes });
  }

  seen = new Set();
  for (const r of rows.contacts) {
    const start = errorsBefore();
    const p = payerOf("contacts", r, true);
    const level = num("contacts", r, "level", "Escalation level", 1, 6, { required: true });
    const nm = str("contacts", r, "name", "Contact name", 120, true);
    const email = str("contacts", r, "email", "Email", 255);
    if (email && !EMAIL.test(email)) issues.push({ sheet: name("contacts"), row: r.row, message: `"${email}" is not a valid email address.` });
    const designation = str("contacts", r, "designation", "Designation", 120);
    const phone = str("contacts", r, "phone", "Phone", 40);
    const location = str("contacts", r, "location", "Location", 120);
    if (p && level && nm) once(seen, `${p.key}|${level}|${nm.toLowerCase()}`, "contacts", r, "This contact");
    if (issues.length === start && p && level && nm)
      payload.contacts.push({ insurer_id: p.insurer_id, tpa_id: p.tpa_id, level, name: nm, designation, email: email?.toLowerCase() ?? null, phone, location });
  }

  seen = new Set();
  for (const r of rows.limits) {
    const start = errorsBefore();
    const p = payerOf("limits", r, false);
    const min = num("limits", r, "min_amount", "Minimum amount", 0, 10_000_000, { required: true, integer: false });
    const reply = num("limits", r, "reply_days", "Days to wait for reply", 1, 180);
    const yn = text(r.v["exclude_copay"]);
    const flag = !yn ? null : ["yes", "y", "true", "1"].includes(norm(yn)) ? true : ["no", "n", "false", "0"].includes(norm(yn)) ? false : undefined;
    if (flag === undefined) issues.push({ sheet: name("limits"), row: r.row, message: "Leave out co-pay must be Yes or No." });
    if (p) once(seen, p.key, "limits", r, p.key === "hospital" ? "The hospital-wide limit" : "This payer");
    if (issues.length === start && p && min !== null) payload.limits.push({ insurer_id: p.insurer_id, tpa_id: p.tpa_id, min_amount: min, exclude_copay: flag ?? null, reply_days: reply });
  }

  const processByLabel = new Map(Object.entries(PROCESS_LABEL).flatMap(([k, l]) => [[norm(l), k], [norm(k), k]] as [string, string][]));
  seen = new Set();
  for (const r of rows.targets) {
    const start = errorsBefore();
    const stepText = text(r.v["process"]);
    const process = stepText ? processByLabel.get(norm(stepText)) : undefined;
    if (!process) issues.push({ sheet: name("targets"), row: r.row, message: stepText ? `Step "${stepText}" is not in the dropdown.` : "Choose a step." });
    const p = payerOf("targets", r, false);
    const unitText = text(r.v["unit"]);
    const unit = !unitText || norm(unitText).startsWith("hour") ? 1 : norm(unitText).startsWith("day") ? 24 : 0;
    if (!unit) issues.push({ sheet: name("targets"), row: r.row, message: "Unit must be Hours or Days." });
    const target = num("targets", r, "target", "Target", 1, unit === 24 ? 365 : 8760, { required: true });
    const description = str("targets", r, "description", "Note", 300);
    if (process && p) once(seen, `${process}|${p.key}`, "targets", r, "This step and payer");
    if (issues.length === start && process && p && target) payload.targets.push({ process, insurer_id: p.insurer_id, tpa_id: p.tpa_id, target_hours: target * unit, description });
  }

  const team: TeamRow[] = [];
  seen = new Set();
  for (const r of rows.team) {
    const start = errorsBefore();
    const nm = str("team", r, "full_name", "Full name", 120, true);
    if (nm && nm.length < 2) issues.push({ sheet: name("team"), row: r.row, message: "Full name needs at least 2 characters." });
    const email = str("team", r, "email", "Work email", 255, true)?.toLowerCase() ?? null;
    if (email && !EMAIL.test(email)) issues.push({ sheet: name("team"), row: r.row, message: `"${email}" is not a valid email address.` });
    const roleText = text(r.v["role"]);
    const role = roleText ? refs.roles.find((x) => norm(x.name) === norm(roleText) || norm(x.key) === norm(roleText)) : undefined;
    if (!role) issues.push({ sheet: name("team"), row: r.row, message: roleText ? `Role "${roleText}" is not a hospital role. Pick it from the dropdown.` : "Choose a role." });
    if (email) once(seen, email, "team", r, "This email");
    if (issues.length === start && nm && email && role) team.push({ full_name: nm, email, roleKey: role.key });
  }

  const counts: Record<SheetKey, number> = {
    hospital: payload.profile ? 1 : 0, contracts: payload.contracts.length, contacts: payload.contacts.length,
    limits: payload.limits.length, targets: payload.targets.length, team: team.length,
  };
  issues.sort((a, b) => a.sheet.localeCompare(b.sheet) || a.row - b.row);
  return { payload, team, issues, counts, total: Object.values(counts).reduce((s, n) => s + n, 0) };
}
