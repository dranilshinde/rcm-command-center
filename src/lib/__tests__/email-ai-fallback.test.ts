import { describe, expect, it } from "vitest";
import { aiProposal, verifiedRefs, type AiExtraction } from "../email-ai-fallback.server";

const ai = (o: Partial<AiExtraction>): AiExtraction => ({ claim_refs: [], event_type: "other", approved_amount: null, paid_amount: null, deduction_amount: null, utr: null, query_text: null, summary: "s", ...o });

describe("AI email fallback safety", () => {
  it("drops claim references the email does not contain", () => {
    expect(verifiedRefs(ai({ claim_refs: ["CLM12345", "INVENTED9"] }), "Ref CLM12345 approved")).toEqual(["CLM12345"]);
  });
  it("never proposes money for payment emails", () => {
    expect(aiProposal(ai({ event_type: "settlement", paid_amount: 5000 }), 1, "").changes).toEqual({});
  });
  it("proposes approved amount only for one matched claim", () => {
    expect(aiProposal(ai({ event_type: "approval", approved_amount: 9000 }), 1, "").changes.approved_amount).toBe(9000);
    expect(aiProposal(ai({ event_type: "approval", approved_amount: 9000 }), 2, "").changes.approved_amount).toBeUndefined();
  });
});
