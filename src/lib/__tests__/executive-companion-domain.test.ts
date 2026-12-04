import { describe, expect, it } from "vitest";
import { buildExecutiveReport, executiveIntent, executivePayerMatches, executivePeriod, unmatchedExecutiveSubject, type ExecutiveClaim } from "../executive-companion-domain";
const now = Date.parse("2026-12-04T04:13:00Z");
const base: ExecutiveClaim = { id: "1", claim_code: "RCM-2026-000001", status: "query", claim_date: "2026-12-01", document_submitted_at: "2026-12-01", payment_date: null,
  claimed_amount: 300000, approved_amount: 250000, settled_amount: 100000, tds_amount: 10000, adjusted_amount: 20000, escalation_level: 0,
  department: "Cardiology", owner: "Demo Owner", readiness_gaps: [{ label: "Discharge summary missing" }], sla_due_at: "2026-12-02" };
const run = (extra: Partial<Parameters<typeof buildExecutiveReport>[0]> = {}) => buildExecutiveReport({ claims: [base], queries: [], tasks: [], payments: [], receipts: [], allocations: [], contacts: [], intent: "overview", period: executivePeriod("",now), now, ...extra });
describe("executive evidence", () => {
  it("preserves duplicate payer ambiguity and resolves a full recorded name", () => {
    const payers = [{ name: "Medi Assist Insurance TPA" }, { name: "Medi Assist Insurance TPA India Pvt Ltd" }];
    expect(executivePayerMatches("Action plan for Medi Assist",payers)).toHaveLength(2);
    expect(executivePayerMatches("Action plan for Medi Assist Insurance TPA",payers)).toEqual([payers[0]]);
  });
  it("refuses unknown named payer or department scope instead of substituting hospital totals", () => {
    expect(unmatchedExecutiveSubject("How is Cardiology performing this quarter?")).toBe("Cardiology");
    expect(unmatchedExecutiveSubject("Action plan for Unknown Payer")).toBe("Unknown Payer");
    expect(unmatchedExecutiveSubject("Who is responsible for pending claims and overdue tasks?")).toBeNull();
    expect(unmatchedExecutiveSubject("Hospital briefing")).toBeNull();
  });
  it("routes collections, risks, departments, responsibility and trends without pretending arbitrary questions are supported", () => {
    expect(executiveIntent("How much payment received? ")).toBe("collections");
    expect(executiveIntent("claims in denial risk")).toBe("risk");
    expect(executiveIntent("which department has most queries")).toBe("departments");
    expect(executiveIntent("who is responsible")).toBe("owners");
    expect(executiveIntent("any specific trend noticed")).toBe("trends");
    expect(executiveIntent("weather tomorrow")).toBeNull();
  });
  it("separates received cash and TDS by payment date, not claim date or cumulative settlement", () => {
    const r = run({ payments: [{ claim_id: "1", amount: 50000, tds_amount: 5000, payment_date: "2026-12-02", bank_receipt_id: null }, { claim_id: "1", amount: 70000, tds_amount: 7000, payment_date: "2026-11-29", bank_receipt_id: null }, { claim_id: "1", amount: 90000, tds_amount: 0, payment_date: null, bank_receipt_id: null }] });
    expect(r.cash).toBe(50000); expect(r.tds).toBe(5000); expect(r.previousCash).toBe(70000); expect(r.outstanding).toBe(120000);
  });
  it("keeps recorded denials separate from prospective operational risk and shows corrective evidence", () => {
    const r = run({ claims: [base,{ ...base, id: "2", status: "denied" }], queries: [{ claim_id: "1", status: "open", category: "documentation", due_at: "2026-12-02" }] });
    expect(r.highRisk).toBe(1); expect(r.denied).toBe(1); expect(r.overdueQueries).toBe(1);
    expect(r.priorities.find(c => c.id === "1")?.score).toBe(65);
    expect(r.priorities.find(c => c.id === "1")?.evidence.length).toBe(4);
  });
  it("attributes departments and recorded owners and leaves missing assignment explicit", () => {
    const r = run({ claims: [base,{ ...base, id: "2", owner: null, department: null }], tasks: [{ claim_id: "1", status: "open", task_type: "query", title: "Reply", due_at: "2026-12-03", owner: "Demo Task Owner", contact: null }] });
    expect(r.departments.find(g => g.name === "Cardiology")?.outstanding).toBe(120000);
    expect(r.owners.find(g => g.name === "Demo Task Owner")?.overdueTasks).toBe(1);
    expect(r.unassigned).toBe(1); expect(r.priorities.find(c => c.id === "1")?.owner).toBe("Demo Owner");
  });
  it("subtracts all linked cash allocations from bank credit without double-counting cash or TDS", () => {
    const r = run({ receipts: [{ id: "r", amount: 100000, receipt_date: "2026-12-02", match_status: "partly_matched" }], allocations: [{ bank_receipt_id: "r", amount: 60000 }] });
    expect(r.unallocated).toBe(40000); expect(r.cash).toBe(0);
  });
  it("routes settled residual balances to internal reconciliation rather than payer chasing", () => {
    const r = run({ claims: [{ ...base, status: "settled" }] });
    expect(r.conflictCount).toBe(1); expect(r.highRisk).toBe(0); expect(r.priorities[0]?.nextMove).toContain("closure balance");
  });
  it("uses comparable claim-date cohorts and only fully resolved, valid-dated cases for settlement turnaround", () => {
    const r = run({ intent: "trends", claims: [{ ...base, status: "settled", approved_amount: 100000, settled_amount: 100000, tds_amount: 0, adjusted_amount: 0, payment_date: "2026-12-03" }, { ...base, id: "2", status: "settled", payment_date: "2026-12-03" }, { ...base, id: "3", status: "denied", claim_date: "2026-11-28" }] });
    expect(r.currentCohort.count).toBe(2); expect(r.currentCohort.tatSample).toBe(1); expect(r.currentCohort.tat).toBe(2);
    expect(r.previousCohort.denialShare).toBe(100);
  });
  it("uses Indian calendar periods and explicit dates with an equal-length preceding baseline", () => {
    expect(executivePeriod("today", Date.parse("2026-12-03T20:00:00Z")).from).toBe("2026-12-04");
    expect(executivePeriod("last month",now)).toEqual({ from: "2026-11-01", to: "2026-11-30", previousFrom: "2026-10-02", previousTo: "2026-10-31" });
    expect(executivePeriod("this quarter",now).from).toBe("2026-10-01");
    expect(executivePeriod("",now,{ from: "2026-01-01", to: "2026-01-02" }).previousFrom).toBe("2025-12-30");
  });
});