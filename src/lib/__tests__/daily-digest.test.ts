import { describe, expect, it } from "vitest";
import { buildDailyDigest, digestHtml, digestText, istDate, type DigestClaim } from "../daily-digest";

const now = Date.parse("2026-12-16T03:00:00Z"); // 08:30 IST on 16 Dec 2026
const base: DigestClaim = {
  id: "a", claim_code: "RCM-1", status: "approved", claim_date: "2026-12-01", document_submitted_at: "2026-12-02T05:00:00Z",
  payment_date: null, next_followup_at: null, claimed_amount: 80000, approved_amount: 60000, settled_amount: 10000, tds_amount: 5000, adjusted_amount: 5000, payer: "Medi Assist",
};
const sec = (d: ReturnType<typeof buildDailyDigest>, key: string) => d.sections.find((s) => s.key === key)!;

describe("morning briefing", () => {
  it("uses the Indian calendar day, not the UTC one", () => {
    expect(istDate(Date.parse("2026-12-15T19:00:00Z"))).toBe("2026-12-16");
  });
  it("totals live outstanding as approved − settled − TDS − adjusted and keeps undecided billing separate", () => {
    const d = buildDailyDigest([base, { ...base, id: "b", status: "submitted", approved_amount: 0, settled_amount: 0, tds_amount: 0, adjusted_amount: 0 }, { ...base, id: "c", status: "settled" }], [], [], now);
    expect(d.kpis).toEqual({ liveOutstanding: 40000, awaitingDecision: 80000, openClaims: 2 });
  });
  it("raises a red alert after 90 days, or after 45 days when ₹1,00,000 or more is at stake", () => {
    const d = buildDailyDigest([
      { ...base, id: "old", document_submitted_at: "2026-09-01T05:00:00Z" },
      { ...base, id: "big", approved_amount: 250000, document_submitted_at: "2026-10-20T05:00:00Z" },
      { ...base, id: "small", document_submitted_at: "2026-10-20T05:00:00Z" },
      { ...base, id: "bigNew", approved_amount: 250000 },
    ], [], [], now);
    expect(sec(d, "red").rows.map((r) => r.id)).toEqual(["big", "old"]);
    expect(sec(d, "red").amount).toBe(230000 + 40000);
  });
  it("flags a promise only when its date has passed with no payment, using the latest promise", () => {
    const paid = { ...base, id: "paid", payment_date: "2026-12-12" };
    const d = buildDailyDigest([base, paid, { ...base, id: "renewed" }], [], [
      { claim_id: "a", commitment_date: "2026-12-10", commitment_amount: 25000, created_at: "2026-12-05T00:00:00Z" },
      { claim_id: "paid", commitment_date: "2026-12-10", commitment_amount: null, created_at: "2026-12-05T00:00:00Z" },
      { claim_id: "renewed", commitment_date: "2026-12-10", commitment_amount: null, created_at: "2026-12-05T00:00:00Z" },
      { claim_id: "renewed", commitment_date: "2026-12-20", commitment_amount: null, created_at: "2026-12-11T00:00:00Z" },
      { claim_id: "a", commitment_date: "2026-12-16", commitment_amount: null, created_at: "2026-12-01T00:00:00Z" },
    ], now);
    expect(sec(d, "promises").rows).toMatchObject([{ id: "a", days: 6, amount: 25000 }]);
  });
  it("lists queries due today or overdue once per claim, and skips future ones", () => {
    const d = buildDailyDigest([{ ...base, status: "query" }, { ...base, id: "b", status: "query" }], [
      { claim_id: "a", due_at: "2026-12-16T12:00:00Z" }, { claim_id: "a", due_at: "2026-12-13T12:00:00Z" }, { claim_id: "b", due_at: "2026-12-17T12:00:00Z" },
    ], [], now);
    expect(sec(d, "queries").rows).toMatchObject([{ id: "a", days: 3, note: "Reply overdue by 3 days" }]);
  });
  it("puts repeat query rounds on the radar even before they fall due, highest round per claim", () => {
    const d = buildDailyDigest([{ ...base, status: "query" }, { ...base, id: "b", status: "query" }, { ...base, id: "c", status: "query" }], [
      { claim_id: "a", due_at: "2026-12-17T12:00:00Z", cycle_number: 2 }, { claim_id: "a", due_at: "2026-12-15T12:00:00Z", cycle_number: 3 },
      { claim_id: "b", due_at: "2026-12-17T12:00:00Z", cycle_number: 1 }, { claim_id: "c", due_at: "2026-12-18T12:00:00Z", cycle_number: 2 },
    ], [], now);
    expect(sec(d, "repeat").rows.map((r) => [r.id, r.note])).toEqual([
      ["a", "3rd query · 12h from the payer — reply overdue by 1 day"],
      ["c", "2nd query · 24h from the payer — reply due 18 Dec 2026"],
    ]);
    expect(sec(d, "queries").rows.map((r) => r.id)).toEqual(["a"]);
  });
  it("lists follow-ups due and claims not submitted 3 days after the claim date", () => {
    const d = buildDailyDigest([
      { ...base, next_followup_at: "2026-12-16T04:00:00Z" },
      { ...base, id: "later", next_followup_at: "2026-12-18T04:00:00Z" },
      { ...base, id: "draft", status: "draft", claim_date: "2026-12-10", approved_amount: 0 },
      { ...base, id: "fresh", status: "ready", claim_date: "2026-12-15", approved_amount: 0 },
    ], [], [], now);
    expect(sec(d, "followups").rows.map((r) => r.id)).toEqual(["a"]);
    expect(sec(d, "unsubmitted").rows).toMatchObject([{ id: "draft", days: 6, amount: 80000 }]);
  });
  it("keeps only the top 15 rows but counts every claim", () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ ...base, id: `c${i}`, document_submitted_at: "2026-08-01T05:00:00Z" }));
    const s = sec(buildDailyDigest(many, [], [], now), "red");
    expect([s.count, s.rows.length, s.amount]).toEqual([20, 15, 800000]);
  });
  it("writes an email version that escapes text and links each claim", () => {
    const d = buildDailyDigest([{ ...base, payer: "A & <B>", document_submitted_at: "2026-08-01T05:00:00Z" }], [], [], now);
    const html = digestHtml(d, "City <Hospital>", (id) => `https://x.test/claims/${id}`);
    expect(html).toContain("A &#38; &#60;B&#62;");
    expect(html).not.toContain("<Hospital>");
    expect(html).toContain('href="https://x.test/claims/a"');
    expect(digestText(d, "City Hospital")).toContain("RED ALERTS — 1 claim, ₹40,000");
  });
});
