import { describe, expect, it } from "vitest";
import { assessClaim, appealStrategy, type AdvisorClaim } from "../claim-advisor-domain";

const now = Date.parse("2026-11-29T12:00:00Z");
const claim: AdvisorClaim = { claim_code: "RCM-2026-000001", status: "submitted", claimed_amount: 300000, approved_amount: 250000, settled_amount: 100000, tds_amount: 10000, readiness_score: 100, document_submitted_at: "2026-11-20" };
const assess = (c: AdvisorClaim) => assessClaim(c, [], [], [], now);

describe("claim recovery advisor", () => {
  it("uses approved minus settled minus TDS, not the claimed amount", () => {
    expect(assess(claim).outstanding).toBe(140000);
  });
  it("gives recorded denials 50 points and same-day priority", () => {
    const report = assess({ ...claim, status: "denied" });
    expect(report.score).toBe(50);
    expect(report.priority).toBe("Today");
    expect(report.band).toBe("Denial recorded");
  });
  it("adds 20 points for open queries and 20 for an overdue reply", () => {
    const report = assessClaim(claim, [{ status: "open", category: "billing", due_at: "2026-11-28" }], [], [], now);
    expect(report.score).toBe(40);
    expect(report.priority).toBe("Today");
  });
  it("does not score closed queries or invalid dates as overdue", () => {
    const report = assessClaim(claim, [{ status: "closed", category: "other", due_at: "2026-11-28" }, { status: "open", category: "other", due_at: "invalid" }], [], [], now);
    expect(report.score).toBe(20);
    expect(report.urgentQueries).toHaveLength(0);
  });
  it("adds 15 points for recorded readiness gaps", () => {
    expect(assess({ ...claim, readiness_gaps: [{ label: "Invoice" }] }).score).toBe(15);
  });
  it("adds 10 points for the configured overdue SLA", () => {
    expect(assess({ ...claim, sla_due_at: "2026-11-28" }).score).toBe(10);
  });
  it("adds 25 points for short payment", () => {
    expect(assess({ ...claim, status: "short_paid" }).score).toBe(25);
  });
  it("only evaluates the latest payer commitment", () => {
    const followups = [{ created_at: "2026-11-28", commitment_date: "2026-12-01" }, { created_at: "2026-11-20", commitment_date: "2026-11-22" }];
    expect(assessClaim(claim, [], [], followups, now).score).toBe(0);
    expect(assessClaim(claim, [], [], [followups[1] ?? { created_at: "" }], now).score).toBe(15);
  });
  it("caps cumulative risk at 100", () => {
    const report = assessClaim({ ...claim, status: "denied", readiness_gaps: [{ label: "Invoice" }], sla_due_at: "2026-11-01" }, [{ status: "open", category: "billing", due_at: "2026-11-01" }], [], [], now);
    expect(report.score).toBe(100);
  });
  it("closed claims do not get chased because of historical gaps or queries", () => {
    const report = assessClaim({ ...claim, status: "closed", readiness_gaps: [{ label: "Invoice" }] }, [{ status: "open", category: "other", due_at: "2026-11-01" }], [], [], now);
    expect(report.score).toBe(0);
    expect(report.priority).toBe("Closed");
  });
  it("urgent recorded tasks get same-day priority without a denial score", () => {
    const report = assessClaim(claim, [], [{ status: "pending", task_type: "appeal_followup", title: "Review appeal", due_at: "2026-11-30T10:00:00Z" }], [], now);
    expect(report.priority).toBe("Today");
    expect(report.score).toBe(0);
  });
  it("generating appeal guidance leaves claim status and balances unchanged", () => {
    const source = { ...claim, status: "denied" };
    appealStrategy(source, "medical_necessity", "Clinical query", "Synthetic payer");
    expect(source.status).toBe("denied");
    expect(source.claimed_amount).toBe(300000);
    expect(source.approved_amount).toBe(250000);
    expect(source.settled_amount).toBe(100000);
    expect(source.tds_amount).toBe(10000);
  });
});