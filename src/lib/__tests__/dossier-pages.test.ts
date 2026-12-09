import { describe, expect, it } from "vitest";
import { pageRanges, pdfSafe } from "../dossier-pages";

describe("dossier page numbering", () => {
  it("starts after the index pages and skips documents with no pages", () => {
    expect(pageRanges(2, [3, 0, 1])).toEqual([{ start: 3, end: 5 }, null, { start: 6, end: 6 }]);
  });
  it("makes rupee amounts printable", () => {
    expect(pdfSafe("₹1,000")).toBe("Rs. 1,000");
  });
});
