/** Pure rules for splitting one bank credit (UTR) across many claims and closing leftover gaps. Mirrors SQL split_receipt / resolve_claim_variance. */

export type AnnexureLine = { ref: string; amount: number; tds: number };
export type SplitLine = { claimCode: string; amount: number; tds: number; outstanding: number };

export const VARIANCE_CATEGORIES = [
  { value: "ppn_discount", label: "PPN / contract discount", help: "Agreed network tariff discount. The hospital absorbs it." },
  { value: "patient_liability", label: "Move to patient", help: "Co-pay, deductible or non-payable items the patient owes." },
  { value: "disputed", label: "Dispute with payer", help: "Wrong deduction. Opens a recovery record in Denials; stays owed." },
  { value: "write_off", label: "Write off", help: "Formally written off. Needs settlement approval rights." },
] as const;
export type VarianceCategory = (typeof VARIANCE_CATEGORIES)[number]["value"];

const num = (v: string | undefined) => {
  const n = Number((v ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

/** Parse pasted annexure rows: claim reference, cash paid, optional TDS. Tab or semicolon separated (Excel paste); comma only when no tabs. Header rows are skipped. */
export function parseAnnexure(text: string): { lines: AnnexureLine[]; skipped: number } {
  const lines: AnnexureLine[] = [];
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const row = raw.trim();
    if (!row) continue;
    const sep = row.includes("\t") ? "\t" : row.includes(";") ? ";" : ",";
    const [ref, a, t] = row.split(sep).map((x) => x.trim());
    const amount = num(a), tds = t ? num(t) : 0;
    if (!ref || !(amount > 0) || !(tds >= 0)) { skipped++; continue; }
    lines.push({ ref, amount, tds });
  }
  return { lines, skipped };
}

/** Totals and blocking errors before a split is posted. */
export function summariseSplit(receiptAmount: number, lines: SplitLine[]) {
  const allocated = lines.reduce((s, l) => s + l.amount, 0);
  const tds = lines.reduce((s, l) => s + l.tds, 0);
  const unallocated = receiptAmount - allocated;
  const errors: string[] = [];
  if (!lines.length) errors.push("Add at least one claim.");
  if (allocated > receiptAmount + 1) errors.push("Allocated cash is more than the bank credit.");
  const codes = new Set<string>();
  for (const l of lines) {
    if (codes.has(l.claimCode)) errors.push(`${l.claimCode} appears twice.`);
    codes.add(l.claimCode);
    if (!(l.amount > 0)) errors.push(`${l.claimCode}: cash must be above zero.`);
    if (l.amount + l.tds > l.outstanding + 1) errors.push(`${l.claimCode}: cash + TDS is more than its outstanding balance.`);
  }
  return { allocated, tds, unallocated, fullyAllocated: Math.abs(unallocated) < 1, errors };
}

/** Turn a payer remittance sheet (CSV text of an emailed CSV/Excel) into split-ready "claim<TAB>paid<TAB>TDS" lines.
 * Columns are found by header names; nothing is guessed when the claim or paid column is missing. */
export function annexureFromSheet(csv: string): { text: string; rows: number; total: number } | null {
  const rows = csv.split(/\r?\n/).map((r) => splitCsv(r)).filter((r) => r.some((c) => c));
  const find = (h: string[], re: RegExp) => h.findIndex((c) => re.test(c.toLowerCase()));
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const h = rows[i] ?? [];
    const ref = find(h, /claim\s*(no|number|id|ref)|^claim$|ccn|al\s*no/);
    const paid = find(h, /net\s*(paid|payable|amount)|paid\s*amount|amount\s*paid|settled\s*amount|transfer(red)?\s*amount/);
    const tds = find(h, /tds/);
    if (ref < 0 || paid < 0) continue;
    const out: string[] = []; let total = 0;
    for (const r of rows.slice(i + 1)) {
      const a = num(r[paid] ?? ""), t = tds >= 0 ? num(r[tds] ?? "") : 0;
      const c = (r[ref] ?? "").trim();
      if (!c || !(a > 0)) continue;
      out.push(`${c}\t${a}\t${t >= 0 ? t : 0}`); total += a;
    }
    return out.length ? { text: out.join("\n"), rows: out.length, total: Math.round(total * 100) / 100 } : null;
  }
  return null;
}

function splitCsv(row: string): string[] {
  const out: string[] = []; let cur = "", q = false;
  for (const ch of row) {
    if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export type AnnexureCandidate = { attachmentId: string; hospitalId: string; total: number; haystack: string };
export type ReceiptForPairing = { id: string; hospitalId: string; amount: number; utr: string | null };

/** Pair bank credits with emailed remittance annexures of the same hospital.
 * A pair needs the annexure total within ₹1 of the credit, plus either the credit's UTR (6+ chars) appearing in the email/attachment
 * text, or — with no UTR evidence anywhere — the amount being unique on both sides. Each annexure and receipt is used once. */
export function pairReceiptsWithAnnexures(receipts: ReceiptForPairing[], annexures: AnnexureCandidate[]): { receiptId: string; attachmentId: string; basis: "utr" | "amount" }[] {
  const out: { receiptId: string; attachmentId: string; basis: "utr" | "amount" }[] = [];
  const used = new Set<string>(), done = new Set<string>();
  const near = (a: number, b: number) => Math.abs(a - b) < 1;
  const utrIn = (r: ReceiptForPairing, a: AnnexureCandidate) => !!r.utr && r.utr.trim().length >= 6 && a.haystack.toUpperCase().includes(r.utr.trim().toUpperCase());
  for (const r of receipts) {
    const hit = annexures.find((a) => !used.has(a.attachmentId) && a.hospitalId === r.hospitalId && near(a.total, r.amount) && utrIn(r, a));
    if (hit) { out.push({ receiptId: r.id, attachmentId: hit.attachmentId, basis: "utr" }); used.add(hit.attachmentId); done.add(r.id); }
  }
  for (const r of receipts) {
    if (done.has(r.id)) continue;
    const same = annexures.filter((a) => !used.has(a.attachmentId) && a.hospitalId === r.hospitalId && near(a.total, r.amount));
    const rivals = receipts.filter((x) => !done.has(x.id) && x.hospitalId === r.hospitalId && near(x.amount, r.amount));
    const only = same[0];
    if (same.length === 1 && rivals.length === 1 && only && !receipts.some((x) => utrIn(x, only))) {
      out.push({ receiptId: r.id, attachmentId: only.attachmentId, basis: "amount" }); used.add(only.attachmentId); done.add(r.id);
    }
  }
  return out;
}
