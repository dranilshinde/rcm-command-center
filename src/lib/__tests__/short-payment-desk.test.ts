import { describe, expect, it } from "vitest";
import { deskState, deskStats, disputedAmount, resolveLimit, type ContestRule } from "../short-payment-desk";

const H = "h1", OTHER = "h2";
const rule = (r: Partial<ContestRule>): ContestRule => ({ hospital_id: H, insurer_id: null, tpa_id: null, min_amount: 0, exclude_copay: null, reply_days: null, ...r });

describe("short-payment contest limits", () => {
  it("uses ₹1,500 and 15 days when the hospital has saved nothing", () => {
    expect(resolveLimit([], H, "i1", "t1")).toEqual({ minAmount: 1500, excludeCopay: false, replyDays: 15, source: "platform" });
  });

  it("lets each hospital set its own limit without affecting another hospital", () => {
    const rules = [rule({ min_amount: 2500, reply_days: 10 }), rule({ hospital_id: OTHER, min_amount: 500 })];
    expect(resolveLimit(rules, H, null, null)).toMatchObject({ minAmount: 2500, replyDays: 10, source: "hospital" });
    expect(resolveLimit(rules, OTHER, null, null)).toMatchObject({ minAmount: 500, source: "hospital" });
  });

  it("prefers the TPA limit, then the insurer limit, then the hospital's own", () => {
    const rules = [rule({ min_amount: 2000, exclude_copay: true }), rule({ insurer_id: "i1", min_amount: 3000 }), rule({ tpa_id: "t1", min_amount: 1000 })];
    expect(resolveLimit(rules, H, "i1", "t1")).toMatchObject({ minAmount: 1000, source: "tpa", excludeCopay: true });
    expect(resolveLimit(rules, H, "i1", "t9")).toMatchObject({ minAmount: 3000, source: "insurer" });
    expect(resolveLimit(rules, H, "i9", null)).toMatchObject({ minAmount: 2000, source: "hospital" });
  });

  it("measures the dispute from the ledger and leaves out co-pay only when asked", () => {
    const claim = { approved_amount: 100000, settled_amount: 90000, tds_amount: 2000, adjusted_amount: 1000, copay: 3000 };
    expect(disputedAmount(claim, false)).toBe(7000);
    expect(disputedAmount(claim, true)).toBe(4000);
    expect(disputedAmount({ ...claim, copay: 50000 }, true)).toBe(0);
  });

  it("contests at or above the limit and parks smaller gaps", () => {
    const limit = resolveLimit([], H, null, null);
    expect(deskState("open", 1500, limit, null, "2026-12-17").state).toBe("contest");
    expect(deskState("open", 1499, limit, null, "2026-12-17").state).toBe("below");
    expect(deskState("open", 0, { ...limit, minAmount: 0 }, null, "2026-12-17").state).toBe("below");
    expect(deskState("recovered", 0, limit, null, "2026-12-17").state).toBe("closed");
  });

  it("flags a sent contest as overdue only after the reply days have passed", () => {
    const limit = resolveLimit([], H, null, null);
    expect(deskState("appealed", 5000, limit, "2026-12-02", "2026-12-17")).toEqual({ state: "in_contest", daysWaiting: 15 });
    expect(deskState("appealed", 5000, limit, "2026-12-01", "2026-12-17")).toEqual({ state: "reply_overdue", daysWaiting: 16 });
    expect(deskState("appealed", 5000, limit, null, "2026-12-17")).toEqual({ state: "in_contest", daysWaiting: null });
  });

  it("totals each group separately", () => {
    expect(deskStats([
      { state: "contest", disputed: 4000, recovered: 0 }, { state: "below", disputed: 300, recovered: 0 },
      { state: "reply_overdue", disputed: 9000, recovered: 0 }, { state: "closed", disputed: 0, recovered: 2500 },
    ])).toEqual({ contestCount: 1, contestAmount: 4000, belowCount: 1, belowAmount: 300, inContestCount: 1, inContestAmount: 9000, overdueCount: 1, recovered: 2500 });
  });
});
