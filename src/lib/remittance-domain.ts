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
