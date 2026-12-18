import { describe, expect, it } from "vitest";
import { commitmentOverdue, contractWatch, scorePayer, type ScoreClaim } from "../payer-governance";

const claim = (o: Partial<ScoreClaim> = {}): ScoreClaim => ({
  status: "settled", claimed_amount: 100000, approved_amount: 100000, settled_amount: 90000, tds_amount: 10000,
  document_submitted_at: "2026-01-01", payment_date: "2026-01-11", ...o,
});
const many = (o: Partial<ScoreClaim> = {}, k = 5) => Array.from({ length: k }, () => claim(o));

describe("payer grade", () => {
  it("gives Grade A for full realisation, no deductions and fast payment; TDS counts as realised", () => {
    const s = scorePayer(many());
    expect(s).toMatchObject({ graded: true, grade: "A", score: 100, realisation: 100, deduction: 0, averageDays: 10 });
  });
  it("weights realisation 60, deductions 25 and speed 15", () => {
    // 80% realised (30), 20% deducted (0), 40 days (5) = 35 → D
    const s = scorePayer(many({ approved_amount: 80000, settled_amount: 72000, tds_amount: 8000, payment_date: "2026-02-10" }));
    expect(s).toMatchObject({ graded: true, grade: "D", score: 35, points: { realisation: 30, deduction: 0, speed: 5 } });
  });
  it("does not grade on fewer than five concluded claims, and ignores claims still in process", () => {
    expect(scorePayer([...many({}, 4), claim({ status: "submitted" }), claim({ status: "approved" })])).toEqual({ graded: false, concluded: 4 });
  });
  it("counts a denied claim as fully deducted", () => {
    const s = scorePayer([...many({}, 4), claim({ status: "denied", approved_amount: 0, settled_amount: 0, tds_amount: 0, payment_date: null })]);
    expect(s.graded && Math.round(s.deduction)).toBe(20);
    expect(s.graded && Math.round(s.realisation)).toBe(80);
  });
  it("grades on realisation and deductions alone when payment dates are missing", () => {
    const s = scorePayer(many({ payment_date: null }));
    expect(s).toMatchObject({ graded: true, grade: "A", score: 100, averageDays: null, points: { speed: null } });
  });
});

describe("contract watch", () => {
  const c = { expiry_date: "2026-12-31", tariff_review_date: null, notice_days: 30, status: "active" };
  it("raises 90, 60 and 30-day alerts before expiry", () => {
    expect(contractWatch(c, "2026-09-01").level).toBe("safe");
    expect(contractWatch(c, "2026-10-02").level).toBe("review");
    expect(contractWatch(c, "2026-11-01").level).toBe("critical");
    expect(contractWatch(c, "2026-12-01")).toMatchObject({ level: "urgent", daysLeft: 30, label: "Expires in 30 days", alert: true, noticeBy: "2026-12-01" });
    expect(contractWatch(c, "2027-01-03")).toMatchObject({ level: "expired", label: "Expired 3 days ago", alert: true });
  });
  it("alerts on a nearer tariff review date, and ignores a review date already passed", () => {
    expect(contractWatch({ ...c, tariff_review_date: "2026-09-20" }, "2026-09-01")).toMatchObject({ level: "urgent", label: "Tariff review in 19 days" });
    expect(contractWatch({ ...c, tariff_review_date: "2026-08-01" }, "2026-09-01").level).toBe("safe");
  });
  it("never alerts on an ended contract", () => {
    expect(contractWatch({ ...c, status: "ended" }, "2027-06-01")).toMatchObject({ level: "ended", alert: false });
  });
});

describe("commitments", () => {
  it("marks a pending promise overdue only after its date", () => {
    expect(commitmentOverdue({ status: "pending", due_date: "2026-12-10" }, "2026-12-11")).toBe(true);
    expect(commitmentOverdue({ status: "pending", due_date: "2026-12-11" }, "2026-12-11")).toBe(false);
    expect(commitmentOverdue({ status: "fulfilled", due_date: "2026-12-01" }, "2026-12-11")).toBe(false);
    expect(commitmentOverdue({ status: "pending", due_date: null }, "2026-12-11")).toBe(false);
  });
});
