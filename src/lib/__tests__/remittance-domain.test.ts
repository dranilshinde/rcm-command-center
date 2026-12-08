import { describe, expect, it } from "vitest";
import { parseAnnexure, summariseSplit, annexureFromSheet } from "../remittance-domain";
import { outstandingAmount } from "../rcm-definitions";

describe("parseAnnexure", () => {
  it("reads Excel-pasted rows with Indian number formatting and skips the header", () => {
    const r = parseAnnexure("Claim No\tPaid\tTDS\nRCM-2026-000001\t1,23,456\t12,345\nCLM/99\t50000");
    expect(r.lines).toEqual([{ ref: "RCM-2026-000001", amount: 123456, tds: 12345 }, { ref: "CLM/99", amount: 50000, tds: 0 }]);
    expect(r.skipped).toBe(1);
  });
});

describe("summariseSplit", () => {
  const line = { claimCode: "A", amount: 60000, tds: 6000, outstanding: 66000 };
  it("is fully allocated when cash lines add up to the bank credit", () => {
    const s = summariseSplit(100000, [line, { ...line, claimCode: "B", amount: 40000, tds: 0, outstanding: 40000 }]);
    expect(s.fullyAllocated).toBe(true);
    expect(s.tds).toBe(6000);
    expect(s.errors).toEqual([]);
  });
  it("blocks allocating more cash than the bank credit", () => {
    expect(summariseSplit(50000, [line]).errors).toContain("Allocated cash is more than the bank credit.");
  });
  it("blocks overpaying a claim beyond its outstanding", () => {
    expect(summariseSplit(100000, [{ ...line, outstanding: 50000 }]).errors[0]).toMatch(/more than its outstanding/);
  });
  it("leaves unallocated money visible as a partial match", () => {
    const s = summariseSplit(100000, [line]);
    expect(s.fullyAllocated).toBe(false);
    expect(s.unallocated).toBe(40000);
  });
});

describe("zero-variance outstanding", () => {
  it("resolved adjustments reduce outstanding to zero", () => {
    expect(outstandingAmount({ approved_amount: 100000, settled_amount: 85000, tds_amount: 9000, adjusted_amount: 6000 })).toBe(0);
  });
});

describe("annexureFromSheet", () => {
  it("finds claim, net paid and TDS columns by header", () => {
    const r = annexureFromSheet('Remittance advice\nSr,Claim No,Patient,Net Paid Amount,TDS\n1,CLM-1,A,"1,000",100\n2,CLM-2,B,500,0\n,,Total,1500,100');
    expect(r).toEqual({ text: "CLM-1\t1000\t100\nCLM-2\t500\t0", rows: 2, total: 1500 });
    expect(parseAnnexure(r!.text).lines).toHaveLength(2);
  });
  it("returns nothing without a paid column", () => {
    expect(annexureFromSheet("Claim No,Patient\nCLM-1,A")).toBeNull();
  });
});
