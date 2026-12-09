/** Page ranges for each indexed document after the cover/index pages. Empty documents get null. */
export function pageRanges(coverPages: number, counts: number[]): ({ start: number; end: number } | null)[] {
  let next = coverPages + 1;
  return counts.map((n) => {
    if (n <= 0) return null;
    const r = { start: next, end: next + n - 1 };
    next += n;
    return r;
  });
}

/** Helvetica (WinAnsi) safe text: rupee becomes "Rs.", other unsupported characters are dropped. */
export function pdfSafe(s: unknown): string {
  return String(s ?? "").replace(/₹/g, "Rs. ").replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022]/g, "");
}
