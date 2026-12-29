import { describe, expect, it } from "vitest";
import { buildCfoReport, cfoPeriod, type CfoClaim, type CfoInput, type CfoPayment } from "../cfo-report-domain";

const NOW = Date.parse("2026-12-29T08:00:00Z");
const claim = (over: Partial<CfoClaim> & { id: string }): CfoClaim => ({
  claim_code: over.id, status: "approved", claim_date: "2026-01-10", document_submitted_at: null, payment_date: null, claimed_amount: 100, approved_amount: 100,
  settled_amount: 0, tds_amount: 0, adjusted_amount: 0, payer: "Star", department: "Cardiology", ...over,
});
const pay = (claim_id: string, amount: number, tds: number, date: string | null): CfoPayment => ({ claim_id, amount, tds_amount: tds, payment_date: date, utr_number: null, bank_receipt_id: null });
const run = (over: Partial<CfoInput>) => buildCfoReport({ claims: [], payments: [], queries: [], deniedClaimIds: [], receipts: [], from: "2026-12-01", to: "2026-12-29", now: NOW, ...over });

describe("CFO three-cohort report", () => {
  it("keeps live AR outside the selected period, less cash, TDS and adjustments", () => {
    const r = run({ claims: [claim({ id: "old", approved_amount: 1000, settled_amount: 300, tds_amount: 50, adjusted_amount: 150 })] });
    expect(r.ar.outstanding).toBe(500);
    expect(r.ar.ageing[4]).toMatchObject({ count: 1, amount: 500 });
    expect(r.billed.count).toBe(0);
    expect(r.collected.cash).toBe(0);
  });

  it("places claims by claim date and cash by payment date", () => {
    const r = run({
      claims: [claim({ id: "a", claim_date: "2026-12-05", claimed_amount: 900 }), claim({ id: "b", claim_date: "2026-08-01", status: "settled", payment_date: "2026-12-10", settled_amount: 90, tds_amount: 10 })],
      payments: [pay("b", 90, 10, "2026-12-10"), pay("b", 5, 0, "2026-11-30")],
    });
    expect(r.billed).toMatchObject({ count: 1, billed: 900 });
    expect(r.collected).toMatchObject({ cash: 90, tds: 10, settledCount: 1 });
  });

  it("computes both realisations on paid claims only, with TDS never counted as leakage", () => {
    const paid = { status: "settled", payment_date: "2026-12-10" };
    const r = run({ claims: [claim({ id: "a", ...paid, approved_amount: 1000, settled_amount: 800, tds_amount: 100 }), claim({ id: "b", ...paid, approved_amount: 1000, settled_amount: 1050 }), claim({ id: "open", claim_date: "2026-12-01", approved_amount: 5000 })] });
    expect(r.collected.cashRealisation).toBe(92.5);
    expect(r.collected.grossRealisation).toBe(97.5);
    expect(r.collected.leakage).toBe(100);
    expect(r.collected.excess).toBe(50);
  });

  it("rates denials on submitted claims and clean claims on decided ones", () => {
    const d = { claim_date: "2026-12-02" };
    const r = run({
      claims: [claim({ id: "ok", ...d }), claim({ id: "q", ...d }), claim({ id: "no", ...d, status: "denied" }), claim({ id: "wait", ...d, status: "submitted" }), claim({ id: "draft", ...d, status: "draft" })],
      queries: [{ claim_id: "q", status: "replied", due_at: null }],
    });
    expect(r.billed).toMatchObject({ count: 4, denied: 1, denialRate: 25, decided: 3, clean: 1, unsentCount: 1 });
    expect(r.billed.cleanRate).toBeCloseTo(100 / 3);
  });

  it("returns no ratio instead of dividing by zero, and hides evidence the role cannot see", () => {
    const r = run({ queries: null, receipts: null });
    expect(r.collected).toMatchObject({ cashRealisation: null, averageDays: null, unallocatedBank: null });
    expect(r.billed).toMatchObject({ denialRate: null, cleanRate: null });
    expect(r.ar.openQueries).toBeNull();
  });

  it("reports cash without a payment entry and unmatched bank credits outside cash received", () => {
    const r = run({
      claims: [claim({ id: "a", status: "settled", payment_date: "2026-12-10", settled_amount: 100 })],
      payments: [{ ...pay("a", 40, 0, "2026-12-10"), bank_receipt_id: "r1" }], receipts: [{ id: "r1", amount: 70 }],
    });
    expect(r.collected).toMatchObject({ cash: 40, unpostedCash: 60, unallocatedBank: 30 });
  });

  it("uses the April to March financial year", () => {
    expect(cfoPeriod("this_fy", "2026-12-29")).toEqual({ from: "2026-04-01", to: "2026-12-29" });
    expect(cfoPeriod("last_fy", "2027-02-10")).toEqual({ from: "2025-04-01", to: "2026-03-31" });
    expect(cfoPeriod("last_quarter", "2027-02-10")).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(cfoPeriod("last_month", "2027-01-31")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
});
