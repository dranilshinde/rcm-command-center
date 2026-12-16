import { describe, expect, it } from "vitest";
import { rehydrate } from "../dpdp-shield";
import { letterBrief } from "../recovery-letter";

const base = { category: "other", atStake: 28000, recovered: 0, claimCode: "RCM-2026-000777", externalClaimNo: "TPA/88/4411", hospital: "Demo Hospital", payer: "Demo TPA",
  claimed: 120000, approved: 100000, settled: 65000, tds: 7000, adjusted: 0, payments: [{ amount: 65000, tds: 7000, utr: "HDFCN26123456789", date: "2026-11-02" }] };

describe("recovery letter brief", () => {
  it("disputes approved minus received, TDS and adjustments for a short payment", () => {
    const b = letterBrief({ ...base, kind: "short_payment" }, "l1", "Package rate applied", "", []);
    expect(b.input).toContain("Unpaid balance disputed: ₹28,000");
    expect(b.input).toContain("billed ₹1,20,000; approved ₹1,00,000; received ₹65,000; TDS ₹7,000");
  });
  it("appeals the amount still at stake for a denial", () => {
    const b = letterBrief({ ...base, kind: "denial", atStake: 120000, recovered: 20000, settled: 0, tds: 0, payments: [] }, "l2", "", "", ["Discharge summary"]);
    expect(b.input).toContain("Amount under appeal: ₹1,00,000");
    expect(b.input).toContain("Escalation — insurer grievance officer");
    expect(b.input).toContain("not stated by payer");
  });
  it("never sends claim numbers or bank references, and restores them afterwards", () => {
    const b = letterBrief({ ...base, kind: "short_payment" }, "l1", "x", "y", []);
    for (const s of ["RCM-2026-000777", "TPA/88/4411", "HDFCN26123456789"]) expect(b.input).not.toContain(s);
    expect(rehydrate("Ref [CLAIM_NO] / [PAYER_CLAIM_NO], UTR [UTR_1]", b.tokens)).toBe("Ref RCM-2026-000777 / TPA/88/4411, UTR HDFCN26123456789");
  });
});
