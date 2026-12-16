import { describe, expect, it } from "vitest";
import { buildUtrIndex, matchReceiptToPayments, normUtr, receiptTokens, type MatchablePayment } from "../bank-utr-matcher";

const H1 = "11111111-1111-1111-1111-111111111111";
const H2 = "22222222-2222-2222-2222-222222222222";

const pay = (id: string, claim_id: string, amount: number, utr_number: string | null, hospital_id = H1): MatchablePayment => ({
  id, claim_id, hospital_id, amount, utr_number,
});

describe("bank-utr-matcher", () => {
  it("matches a single-claim exact UTR payment within ₹1 tolerance", () => {
    const idx = buildUtrIndex([pay("p1", "c1", 48500, "HDFCN26031500012")]);
    const res = matchReceiptToPayments({ hospital_id: H1, amount: 48500.4, utr_number: "hdfcn-260315-00012" }, idx);
    expect(res?.matchStatus).toBe("matched");
    expect(res?.claimIds).toEqual(["c1"]);
    expect(res?.groupTotal).toBe(48500);
    expect(res?.variance).toBe(0.4);
  });

  it("matches a bulk bank credit against the sum of all claims sharing one UTR instead of marking overpaid", () => {
    const idx = buildUtrIndex([
      pay("p1", "c1", 50000, "SBINR52026031801"),
      pay("p2", "c2", 30000, "SBINR52026031801"),
      pay("p3", "c3", 20000, "SBINR52026031801"),
    ]);
    const res = matchReceiptToPayments({ hospital_id: H1, amount: 100000, utr_number: "SBINR52026031801" }, idx);
    expect(res?.matchStatus).toBe("matched");
    expect(res?.claimIds).toEqual(["c1", "c2", "c3"]);
    expect(res?.groupTotal).toBe(100000);
    expect(res?.variance).toBe(0);
  });

  it("flags short_paid or overpaid when bulk bank credit differs from the full UTR group total", () => {
    const idx = buildUtrIndex([
      pay("p1", "c1", 40000, "ICICR26031900099"),
      pay("p2", "c2", 35000, "ICICR26031900099"),
    ]);
    const shortRes = matchReceiptToPayments({ hospital_id: H1, amount: 70000, utr_number: "ICICR26031900099" }, idx);
    expect(shortRes?.matchStatus).toBe("short_paid");
    expect(shortRes?.variance).toBe(-5000);

    const overRes = matchReceiptToPayments({ hospital_id: H1, amount: 80000, utr_number: "ICICR26031900099" }, idx);
    expect(overRes?.matchStatus).toBe("overpaid");
    expect(overRes?.variance).toBe(5000);
  });

  it("matches truncated 8-character UTR suffixes and UTRs embedded inside bank narration", () => {
    const idx = buildUtrIndex([
      pay("p1", "c1", 62000, "AXISCN0099887766"),
      pay("p2", "c2", 18000, "AXISCN0099887766"),
    ]);
    const truncated = matchReceiptToPayments({ hospital_id: H1, amount: 80000, utr_number: "99887766" }, idx);
    expect(truncated?.matchStatus).toBe("matched");
    expect(truncated?.claimIds).toEqual(["c1", "c2"]);

    const fromNarration = matchReceiptToPayments({
      hospital_id: H1,
      amount: 80000,
      utr_number: null,
      narration: "NEFT CR-MEDI ASSIST TPA-REF/AXISCN0099887766/SETTLEMENT",
    }, idx);
    expect(fromNarration?.matchStatus).toBe("matched");
    expect(fromNarration?.matchedUtr).toBe("AXISCN0099887766");
  });

  it("refuses ambiguous 8-character suffixes and isolates hospitals", () => {
    const idx = buildUtrIndex([
      pay("p1", "c1", 10000, "HDFC111188889999", H1),
      pay("p2", "c2", 10000, "SBIN222288889999", H1),
      pay("p3", "c3", 25000, "UTIB990011223344", H2),
    ]);
    expect(matchReceiptToPayments({ hospital_id: H1, amount: 10000, utr_number: "88889999" }, idx)).toBeNull();
    expect(matchReceiptToPayments({ hospital_id: H1, amount: 25000, utr_number: "UTIB990011223344" }, idx)).toBeNull();
    expect(normUtr("utib-9900/1122")).toBe("UTIB99001122");
    expect(receiptTokens("ABC12345", "NEFT ABC12345 DEF67890")).toEqual(["ABC12345", "DEF67890"]);
  });
});