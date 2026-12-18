import { describe, expect, it } from "vitest";
import { canChangeStatus, hospitalLimit, payerAccountChange, payerInvite } from "../payer-access";

const id = "11111111-1111-4111-8111-111111111111";
const base = { email: " Rep@Payer.IN ", fullName: "Asha Rao", payerKind: "tpa", payerId: id, payerRole: "adjudicator", hospitalIds: [], redirectTo: "https://example.com/auth" };

describe("payer account rules", () => {
  it("lets an active account be suspended or revoked", () => {
    expect(canChangeStatus("active", "suspended")).toBe(true);
    expect(canChangeStatus("active", "revoked")).toBe(true);
  });
  it("lets a suspended account be restored or revoked", () => {
    expect(canChangeStatus("suspended", "active")).toBe(true);
    expect(canChangeStatus("suspended", "revoked")).toBe(true);
  });
  it("keeps a revoked account revoked", () => {
    expect(canChangeStatus("revoked", "active")).toBe(false);
    expect(canChangeStatus("revoked", "suspended")).toBe(false);
  });
  it("treats no chosen hospitals as all contracted hospitals, and removes repeats", () => {
    expect(hospitalLimit([])).toBeNull();
    expect(hospitalLimit([id, id])).toEqual([id]);
  });
  it("normalises the invited email and requires exactly one payer", () => {
    expect(payerInvite.parse(base).email).toBe("rep@payer.in");
    expect(() => payerInvite.parse({ ...base, payerId: "" })).toThrow();
    expect(() => payerInvite.parse({ ...base, payerKind: "hospital" })).toThrow();
    expect(() => payerInvite.parse({ ...base, payerRole: "super_admin" })).toThrow();
  });
  it("rejects an unknown status", () => {
    expect(() => payerAccountChange.parse({ id, status: "deleted" })).toThrow();
  });
});
