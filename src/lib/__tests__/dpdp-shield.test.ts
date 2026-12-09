import { describe, expect, it } from "vitest";
import { looksIdentifying, rehydrate, shield } from "../dpdp-shield";
import { checklist, readiness } from "../scheme-deficiency-domain";

describe("dpdp shield", () => {
  const text = "Patient Ramesh Kumar, Aadhaar 2345 6789 0123, ABHA 12-3456-7890-1234, mobile 9876543210, mail r.k@example.in, Dr Anita Rao advised ICU.";
  const r = shield(text, [{ token: "PATIENT", value: "Ramesh Kumar" }, { token: "DOCTOR_1", value: "Anita Rao" }]);
  it("removes names and identifiers", () => {
    for (const s of ["Ramesh", "Kumar", "2345 6789 0123", "12-3456-7890-1234", "9876543210", "r.k@example.in", "Anita"]) expect(r.masked).not.toContain(s);
    expect(looksIdentifying(r.masked)).toBe(false);
    expect(looksIdentifying(text)).toBe(true);
  });
  it("restores the original identifiers locally", () => {
    const back = rehydrate(r.masked, r.map);
    expect(back).toContain("2345 6789 0123");
    expect(back).toContain("9876543210");
    expect(back).toContain("Ramesh Kumar");
  });
  it("keeps clinical text", () => { expect(r.masked).toContain("advised ICU"); });
});

describe("scheme checklist", () => {
  it("adds scheme-specific documents and reports missing ones", () => {
    const items = checklist("cghs", "implant");
    expect(items).toContain("Implant barcode / batch sticker");
    expect(items).toContain("CGHS card and referral / permission letter");
    const r = readiness(items, new Set([items[0] ?? ""]));
    expect(r.done).toBe(1);
    expect(r.missing.length).toBe(items.length - 1);
  });
});
