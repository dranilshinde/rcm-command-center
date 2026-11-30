import { describe, expect, it } from "vitest";
import { buildPayerDossier, type DossierClaim } from "../payer-dossier-domain";
const now = Date.parse("2026-11-30T00:00:00Z");
const base: DossierClaim = { id: "a", claim_code: "RCM-2026-000001", status: "approved", claim_date: "2026-07-01", document_submitted_at: "2026-07-01", payment_date: null, claimed_amount: 300000, approved_amount: 250000, settled_amount: 100000, tds_amount: 5000 };
describe("payer meeting evidence", () => {
  it("keeps cash, TDS and approved outstanding separate", () => {
    const r = buildPayerDossier([base], [], now, null);
    expect(r.totals.cash).toBe(100000); expect(r.totals.tds).toBe(5000); expect(r.outstanding).toBe(145000);
    expect(r.cashRealisation).toBeCloseTo(33.3333); expect(r.over90).toBe(145000);
  });
  it("does not age missing submission dates using claim dates", () => {
    const r = buildPayerDossier([{ ...base, document_submitted_at: null }], [], now, null);
    expect(r.unknownAge).toBe(145000); expect(r.over90).toBe(0); expect(r.topClaims[0]?.age).toBeNull();
  });
  it("measures TAT only on completed fully paid claims with valid dates", () => {
    const r = buildPayerDossier([base, { ...base, id:"b", status:"settled", settled_amount:245000, payment_date:"2026-07-21" }, { ...base, id:"c", status:"short_paid", payment_date:"2026-07-11" }], [], now, 30);
    expect(r.averageTat).toBe(20); expect(r.tatSample).toBe(1);
  });
  it("groups actual recovery records and excludes other claim cohorts", () => {
    const r = buildPayerDossier([base], [{ claim_id:"a", category:"tariff", amount:20000, recovered_amount:5000, status:"open" }, { claim_id:"other", category:"tariff", amount:90000, recovered_amount:0, status:"open" }], now, null);
    expect(r.reasons[0]?.unresolved).toBe(15000); expect(r.reasons[0]?.count).toBe(1);
  });
  it("reports current denial share, not a predicted denial probability", () => {
    const r = buildPayerDossier([base, { ...base, id:"b", status:"denied" }, { ...base, id:"c", status:"draft" }], [], now, null);
    expect(r.denialShare).toBe(50); expect(r.submittedCount).toBe(2);
  });
  it("returns unavailable ratios for an empty cohort", () => {
    const r = buildPayerDossier([], [], now, null);
    expect(r.cashRealisation).toBeNull(); expect(r.averageTat).toBeNull(); expect(r.outstanding).toBe(0);
  });
  it("separates settled balance conflicts from aged payer chase asks", () => {
    const r = buildPayerDossier([{ ...base, status:"settled" }], [], now, null);
    expect(r.balanceConflictCount).toBe(1); expect(r.conflictAmount).toBe(145000);
    expect(r.outstanding).toBe(145000); expect(r.over90).toBe(0);
  });
});