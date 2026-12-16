import { describe, expect, it } from "vitest";
import { claimMergeValues, mailtoLink, renderTemplate, unknownTokens } from "../comm-templates";

describe("communication templates", () => {
  it("fills placeholders and reports the ones with no value instead of sending blanks", () => {
    const r = renderTemplate("Dear {{tpa}}, claim {{ Claim }} is pending {{days}} days. {{sender}}", { tpa: "Medi Assist", claim: "RCM-1", days: "  " });
    expect(r.text).toBe("Dear Medi Assist, claim RCM-1 is pending {{days}} days. {{sender}}");
    expect(r.missing).toEqual(["days", "sender"]);
  });
  it("flags misspelt placeholders and leaves them untouched", () => {
    expect(unknownTokens("{{hosptial}} {{claim}} {{HOSPTIAL}}")).toEqual(["hosptial"]);
    expect(renderTemplate("{{hosptial}}", { hospital: "X" })).toEqual({ text: "{{hosptial}}", missing: [] });
  });
  it("builds claim values with outstanding = approved − settled − TDS − adjusted and days since submission", () => {
    const v = claimMergeValues(
      { claim_code: "RCM-9", external_claim_no: null, claimed_amount: 120000, approved_amount: 100000, settled_amount: 60000, tds_amount: 10000, adjusted_amount: 2000, document_submitted_at: "2026-11-01" },
      { hospital: "City Hospital", tpa: null, insurer: "Star Health", patient: "A B" }, new Date("2026-12-16T10:00:00"));
    expect(v).toMatchObject({ claim: "RCM-9", outstanding: "₹28,000", approved: "₹1,00,000", days: "45", submitted_on: "01-11-2026", tpa: "Star Health", insurer: "Star Health", today: "16-12-2026" });
    expect(v.payer_claim_no).toBeUndefined();
  });
  it("uses the TPA name for {{tpa}} when there is one", () => {
    expect(claimMergeValues({ claim_code: "X" }, { tpa: "Paramount", insurer: "Star" }).tpa).toBe("Paramount");
  });
  it("builds a mail link with encoded subject and body", () => {
    expect(mailtoLink(" a@b.in ", "Claim & status", "Line 1\nLine 2")).toBe("mailto:a%40b.in?subject=Claim%20%26%20status&body=Line%201%0ALine%202");
  });
});
