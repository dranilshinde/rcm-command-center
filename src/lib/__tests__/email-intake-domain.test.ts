import { describe, expect, it } from "vitest";
import { extractClaimNumberCandidates, parseGmailMessage } from "../email-intake-domain";

describe("incoming email routing", () => {
  it("keeps claim numbers exactly as written, without changing case or punctuation", () => {
    const c = extractClaimNumberCandidates("Re: Claim RCM-2026-000123 query", "Ref CLM/45/2026.");
    expect(c).toContain("RCM-2026-000123");
    expect(c).toContain("CLM/45/2026");
    expect(c).not.toContain("rcm-2026-000123");
  });
  it("ignores words that cannot be claim numbers", () => {
    expect(extractClaimNumberCandidates("Dear team please find approval")).toEqual([]);
  });
  it("reads the sender and plain-text body of a Gmail message", () => {
    const body = btoa("Claim X-1001 approved").replace(/\+/g, "-").replace(/\//g, "_");
    const m = parseGmailMessage({ id: "g1", internalDate: "0", payload: { mimeType: "text/plain", body: { data: body }, headers: [{ name: "From", value: "TPA Desk <desk@example.invalid>" }, { name: "Subject", value: "Approval" }] } });
    expect(m.senderEmail).toBe("desk@example.invalid");
    expect(m.senderName).toBe("TPA Desk");
    expect(m.bodyText).toBe("Claim X-1001 approved");
  });
});