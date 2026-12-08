import { describe, expect, it } from "vitest";
import { parsePayerEmail, payerFromSender } from "../email-parser-domain";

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
  it("recognises a known TPA sender, request type and deduction", () => {
    const r = parsePayerEmail({ ...base, senderEmail: "cashless@claims.mediassist.in", body: "Enhancement approval. Approved amount Rs 80,000. Deduction amount Rs 4,500 non-medical items." });
    expect(r.payer).toBe("Medi Assist");
    expect(r.requestType).toBe("enhancement");
    expect(r.facts.some((f) => f.includes("₹4,500"))).toBe(true);
  });
  it("raises confidence for a known payer only with one matched claim", () => {
    const body = "Your claim is under process.";
    expect(parsePayerEmail({ ...base, body, senderEmail: "x@starhealth.in" }).confidence).toBe("high");
    expect(parsePayerEmail({ ...base, body, senderEmail: "x@gmail.com" }).confidence).toBe("medium");
    expect(parsePayerEmail({ ...base, body, matchedClaims: 2, senderEmail: "x@starhealth.in" }).confidence).toBe("medium");
  });
  it("does not treat lookalike domains as payers", () => {
    expect(payerFromSender("a@fakemediassist.in")).toBeNull();
  });
});
