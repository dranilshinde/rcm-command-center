import { describe, expect, it } from "vitest";
import { parsePayerEmail } from "../email-parser-domain";

const base = { subject: "", body: "", receivedAt: "2026-12-01T00:00:00.000Z", matchedClaims: 1 };

describe("parsePayerEmail", () => {
  it("proposes denied for repudiation wording", () => {
    const r = parsePayerEmail({ ...base, body: "We regret to inform the claim is repudiated under exclusion 4." });
    expect(r.eventType).toBe("denial");
    expect(r.changes.status).toBe("denied");
  });
  it("proposes a query with due date from 'within N days'", () => {
    const r = parsePayerEmail({ ...base, body: "Kindly provide discharge summary within 7 days." });
    expect(r.changes.status).toBe("query");
    expect(r.changes.query_due_at).toBe("2026-12-08T00:00:00.000Z");
  });
  it("proposes approved amount only for a single matched claim", () => {
    const one = parsePayerEmail({ ...base, body: "Final approval granted. Approved amount Rs. 1,25,000.00" });
    expect(one.changes).toEqual({ status: "approved", approved_amount: 125000 });
    const many = parsePayerEmail({ ...base, matchedClaims: 2, body: "Final approval granted. Approved amount Rs. 1,25,000.00" });
    expect(many.changes.approved_amount).toBeUndefined();
  });
  it("never proposes money changes for settlement mails", () => {
    const r = parsePayerEmail({ ...base, body: "Payment processed. UTR No: HDFCN52026120112 paid amount 98,500" });
    expect(r.eventType).toBe("settlement");
    expect(r.changes).toEqual({});
  });
  it("reads attachment text", () => {
    const r = parsePayerEmail({ ...base, attachmentText: "Claim has been rejected" });
    expect(r.eventType).toBe("denial");
  });
});
