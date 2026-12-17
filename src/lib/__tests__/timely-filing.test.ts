import { describe, expect, it } from "vitest";
import { filingCountdown, filingOrder } from "../timely-filing";
const now = Date.parse("2026-12-17T00:00:00+05:30");
describe("operational filing countdown", () => {
  it("starts at discharge midnight IST, not claim creation", () => {
    const r = filingCountdown("2026-12-16", 72, null, "draft", now);
    expect(r.deadline).toBe("2026-12-18T18:30:00.000Z"); expect(r.hoursLeft).toBe(48); expect(r.state).toBe("critical");
  });
  it("is critical at the exact deadline and overdue afterwards", () => {
    expect(filingCountdown("2026-12-14", 72, null, "ready", now).state).toBe("critical");
    expect(filingCountdown("2026-12-14", 72, null, "ready", now + 1).state).toBe("overdue");
  });
  it("includes weekends in elapsed-hour targets", () => { expect(filingCountdown("2026-12-12", 72, null, "draft", now).hoursLeft).toBe(-48); });
  it("stops on submitted date or post-submission status", () => {
    expect(filingCountdown("2026-12-12", 72, "2026-12-13", "draft", now).state).toBe("submitted");
    expect(filingCountdown("2026-12-12", 72, null, "submitted", now).state).toBe("submitted");
  });
  it("does not invent discharge dates or use future/invalid dates", () => { for (const d of [null, "2026-02-30", "2026-12-18"]) expect(filingCountdown(d, 72, null, "draft", now).state).toBe("unknown"); });
  it("uses longer configured payer targets", () => {
    expect(filingCountdown("2026-12-16", 144, null, "draft", now).state).toBe("approaching");
    expect(filingCountdown("2026-12-16", 240, null, "draft", now).state).toBe("safe");
  });
  it("sorts oldest deadline first and unknown last", () => {
    const old = filingCountdown("2026-12-12", 72, null, "draft", now), fresh = filingCountdown("2026-12-16", 72, null, "draft", now), missing = filingCountdown(null, 72, null, "draft", now);
    expect(filingOrder(old, fresh)).toBeLessThan(0); expect(filingOrder(fresh, missing)).toBeLessThan(0);
  });
});
