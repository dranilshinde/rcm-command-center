import { describe, expect, it } from "vitest";
import { batchValues, buildBatches, dueToday, emailList, gmailRaw, outlookPayload, pendingCsv, type PendingClaim } from "../tpa-reminders";

const NOW = Date.parse("2026-12-17T06:00:00Z"); // Thursday in India
const claim = (o: Partial<PendingClaim>): PendingClaim => ({
  id: "1", claim_code: "RCM-1", external_claim_no: null, status: "submitted", claim_date: "2026-11-01", document_submitted_at: "2026-11-17",
  claimed_amount: 100000, approved_amount: 0, settled_amount: 0, tds_amount: 0, adjusted_amount: 0, payerKey: "tpa:a", payerName: "Medi Assist", ...o,
});

describe("TPA pending-claim reminders", () => {
  it("groups pending claims by payer with count, total and oldest age, largest total first", () => {
    const { batches, unassigned } = buildBatches([
      claim({ id: "1", claim_code: "RCM-1" }), // awaiting decision: billed amount pending, 30 days
      claim({ id: "2", claim_code: "RCM-2", status: "approved", approved_amount: 80000, settled_amount: 50000, tds_amount: 5000, adjusted_amount: 5000, document_submitted_at: "2026-10-18" }), // 20,000 pending, 60 days
      claim({ id: "3", claim_code: "RCM-3", payerKey: "ins:b", payerName: "Star Health", claimed_amount: 500000 }),
      claim({ id: "4", payerKey: null, payerName: null }),
    ], NOW, 7);
    expect(unassigned).toBe(1);
    expect(batches.map((b) => [b.payerName, b.count, b.total, b.oldestDays])).toEqual([["Star Health", 1, 500000, 30], ["Medi Assist", 2, 120000, 60]]);
    expect(batches[1]?.claims.map((c) => c.claim_code)).toEqual(["RCM-2", "RCM-1"]);
  });
  it("leaves out settled, fully paid, too-recent and not-yet-submitted claims", () => {
    const { batches } = buildBatches([
      claim({ status: "settled" }), claim({ status: "draft" }),
      claim({ status: "approved", approved_amount: 50000, settled_amount: 45000, tds_amount: 5000 }),
      claim({ document_submitted_at: "2026-12-14" }),
    ], NOW, 7);
    expect(batches).toEqual([]);
  });
  it("writes a CSV without patient names and neutralises formula cells", () => {
    const { batches } = buildBatches([claim({ external_claim_no: '=HYPERLINK("x")', claim_code: "RCM,1" })], NOW, 0);
    const lines = pendingCsv(batches[0]!).split("\r\n");
    expect(lines[0]).toBe("Hospital Claim No,Payer Claim No,Submitted On,Claimed INR,Approved INR,Settled INR,TDS INR,Pending INR,Age (days),Status");
    expect(lines[1]).toBe('"RCM,1","\'=HYPERLINK(""x"")",17-11-2026,100000,0,0,0,100000,30,submitted');
    expect(lines[0]).not.toMatch(/patient/i);
  });
  it("fills the batch placeholders", () => {
    const { batches } = buildBatches([claim({})], NOW, 0);
    expect(batchValues(batches[0]!, { hospital: "Demo Hospital", sender: "Desk" }, NOW)).toMatchObject({ tpa: "Medi Assist", claim_count: "1", total_pending: "₹1,00,000", oldest_days: "30", today: "17-12-2026" });
  });
  it("sends only on the chosen India weekdays", () => {
    expect(dueToday([4], NOW)).toBe(true);
    expect(dueToday([1, 5], NOW)).toBe(false);
    expect(dueToday([5], Date.parse("2026-12-17T19:00:00Z"))).toBe(true); // already Friday in India
  });
  it("keeps only plain email addresses", () => {
    expect(emailList("Claims@TPA.in; bad@, x@y.co\nclaims@tpa.in, a@b.c\r\nBcc: z@z.zz")).toEqual(["claims@tpa.in", "x@y.co", "a@b.c", "z@z.zz"]);
    expect(emailList(null)).toEqual([]);
  });
  it("builds Gmail and Outlook messages with the CSV attached and no header injection", () => {
    const mail = { to: ["a@b.co"], cc: ["c@d.co"], subject: "Pending ₹5\r\nBcc: x@y.z", text: "Hello <team>", fileName: "p.csv", csv: "a,b\r\n" };
    const raw = atob(gmailRaw(mail, "B").replace(/-/g, "+").replace(/_/g, "/"));
    expect(raw).toContain("To: a@b.co\r\nCc: c@d.co\r\nSubject: =?UTF-8?B?");
    expect(raw).not.toContain("\r\nBcc:");
    expect(raw).toContain('Content-Disposition: attachment; filename="p.csv"');
    expect(raw).toContain(btoa("a,b\r\n"));
    const o = outlookPayload(mail);
    expect(o.message.subject).toBe("Pending ₹5 Bcc: x@y.z");
    expect(o.message.attachments[0]).toMatchObject({ name: "p.csv", contentBytes: btoa("a,b\r\n") });
    expect(o.message.toRecipients).toEqual([{ emailAddress: { address: "a@b.co" } }]);
  });
});
