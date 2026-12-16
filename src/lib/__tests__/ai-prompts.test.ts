import { describe, expect, it } from "vitest";
import { bannedFound, resolvePrompt, styleAddendum } from "../ai-prompts";

const rows = [
  { feature_key: "denial_appeal", hospital_id: null, house_style: "Formal tone.", banned_phrases: ["We apologize"], is_active: true },
  { feature_key: "denial_appeal", hospital_id: "h1", house_style: "Assertive tone.", banned_phrases: [" hope this finds you well ", ""], is_active: true },
  { feature_key: "short_payment_dispute", hospital_id: null, house_style: "", banned_phrases: [], is_active: false },
];

describe("ai prompt library", () => {
  it("uses the hospital's own setting before the platform default", () => {
    expect(resolvePrompt(rows, "denial_appeal", "h1")).toMatchObject({ source: "hospital", houseStyle: "Assertive tone.", banned: ["hope this finds you well"] });
    expect(resolvePrompt(rows, "denial_appeal", "h2")).toMatchObject({ source: "platform", houseStyle: "Formal tone." });
  });
  it("falls back to built-in wording, switched on, when nothing is saved", () => {
    expect(resolvePrompt(rows, "scheme_query_reply", "h1")).toEqual({ active: true, houseStyle: "", banned: [], source: "built-in" });
  });
  it("carries the off switch from the platform default", () => {
    expect(resolvePrompt(rows, "short_payment_dispute", "h1").active).toBe(false);
  });
  it("adds house style after the fixed rules and flags banned phrases in a draft", () => {
    const p = resolvePrompt(rows, "denial_appeal", null);
    expect(styleAddendum(p)).toContain("only where it does not conflict with any rule above: Formal tone.");
    expect(styleAddendum(p)).toContain('"We apologize"');
    expect(bannedFound("we APOLOGIZE for the delay", p.banned)).toEqual(["We apologize"]);
    expect(styleAddendum(resolvePrompt([], "denial_appeal", null))).toBe("");
  });
});
