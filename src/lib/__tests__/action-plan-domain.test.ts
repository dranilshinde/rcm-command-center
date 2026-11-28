import { describe, expect, it } from "vitest";
import { buildClaimPlan, buildPayerPlan, extractClaimRef, matchPayer, type PlanClaim } from "../action-plan-domain";

const now = new Date("2026-06-01T00:00:00Z").getTime();
const base: PlanClaim = { id: "1", claim_code: "RCM-2026-000001", status: "approved", claim_date: "2026-04-01", document_submitted_at: "2026-04-01", claimed_amount: 300000, approved_amount: 250000, settled_amount: 0, tds_amount: 0, escalation_level: 0 };

describe("action plan", () => {
  it("reads claim references from speech", () => {
    expect(extractClaimRef("action plan for rcm 2026 45")).toBe("RCM-2026-000045");
  });
  it("matches payer names ignoring TPA suffix", () => {
    expect(matchPayer("give me plan for medi assist", [{ name: "Medi Assist TPA" }, { name: "Star Health" }])?.name).toBe("Medi Assist TPA");
    expect(matchPayer("hello", [{ name: "Star Health" }])).toBeNull();
  });
  it("sums outstanding and flags approved-unpaid and high-value claims", () => {
    const p = buildPayerPlan([base, { ...base, id: "2", claim_code: "RCM-2026-000002", status: "settled", settled_amount: 250000 }], [], now);
    expect(p.summary.blocked).toBe(250000);
    expect(p.summary.claims).toBe(1);
    expect(p.summary.highValue).toBe(1);
    expect(p.steps[0]!.claims).toEqual(["RCM-2026-000001"]);
  });
  it("puts open query reply first for a claim", () => {
    const p = buildClaimPlan({ ...base, status: "query" }, [{ claim_id: "1", category: "documentation", due_at: "2026-05-01", status: "open" }], now);
    expect(p.steps[0]!.title).toMatch(/query/);
    expect(p.causes[0]).toMatch(/past due/);
  });
});
