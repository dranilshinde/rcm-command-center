import { describe, expect, it } from "vitest";
import { dossierHtml, dossierIndex } from "../scheme-dossier";
import { checklist } from "../scheme-deficiency-domain";

describe("scheme dossier", () => {
  const all = checklist("pmjay", "surgical");
  it("numbers documents in scheme order and lists the missing ones", () => {
    const r = dossierIndex({ scheme: "pmjay", scenario: "surgical", completed: all.slice(1) });
    expect(r.rows.map((x) => x.no)).toEqual(all.map((_, i) => i + 1));
    expect(r.missing).toEqual([all[0]]);
  });
  it("marks a complete checklist ready and an incomplete one not ready", () => {
    expect(dossierHtml({ claimCode: "C1", checklist: { scheme: "pmjay", scenario: "surgical", completed: all } })).toContain("READY — all");
    expect(dossierHtml({ claimCode: "C1", checklist: { scheme: "pmjay", scenario: "surgical", completed: [] } })).toContain("NOT READY");
  });
  it("escapes claim text", () => {
    expect(dossierHtml({ claimCode: "<b>x", checklist: { scheme: "cghs", scenario: "medical", completed: [] } })).not.toContain("<b>x");
  });
});
