import { describe, expect, it } from "vitest";
import { checklist, submissionGate } from "../scheme-deficiency-domain";

describe("strict government submission gate", () => {
  for (const scheme of ["pmjay", "cghs", "echs"] as const) {
    it(`${scheme} blocks missing documents and permits a complete saved checklist`, () => {
      const items = checklist(scheme, "medical");
      expect(submissionGate({ scheme, scenario: "medical", completed: [] }, scheme).blocked).toBe(true);
      expect(submissionGate({ scheme, scenario: "medical", completed: items }, scheme).blocked).toBe(false);
      expect(submissionGate({ scheme, scenario: "medical", completed: items.filter(i => i !== "Final bill with breakup") }, scheme).missing).toContain("Final bill with breakup");
    });
  }
  it("blocks absent and mismatched checklists for recognised government payers", () => {
    expect(submissionGate(null, "AB-PMJAY TMS 2.0").blocked).toBe(true);
    expect(submissionGate({ scheme: "pmjay", scenario: "medical", completed: checklist("pmjay", "medical") }, "CGHS").blocked).toBe(true);
  });
  it("does not block unrelated commercial payers", () => {
    expect(submissionGate(null, "Commercial Insurance").blocked).toBe(false);
  });
});