import { describe, expect, it } from "vitest";
import { cycleDueAt, cycleHours, cycleLabel, cycleRisk, detectCycleFromText, effectiveCycle, isRepeat, queryCountdown } from "../query-escalator";

describe("repeat payer query rules", () => {
  it("reads the round from the payer's wording", () => {
    expect(detectCycleFromText("Kindly share the discharge summary")).toBe(1);
    expect(detectCycleFromText("2nd query: ICU charges justification")).toBe(2);
    expect(detectCycleFromText("Re-query raised, clarification required again")).toBe(2);
    expect(detectCycleFromText("Documents still pending from hospital")).toBe(2);
    expect(detectCycleFromText("Third deficiency letter issued")).toBe(3);
    expect(detectCycleFromText("FINAL REMINDER - compliance awaited")).toBe(3);
    expect(detectCycleFromText("Repeated deficiency in implant invoice")).toBe(3);
    expect(detectCycleFromText(null)).toBe(1);
  });
  it("takes the highest of claim history, wording and staff choice", () => {
    expect(effectiveCycle(0, "Share bills")).toBe(1);
    expect(effectiveCycle(1, "Share bills")).toBe(2);
    expect(effectiveCycle(0, "second query on room rent")).toBe(2);
    expect(effectiveCycle(3, "second query")).toBe(4);
    expect(effectiveCycle(0, "Share bills", 3)).toBe(3);
  });
  it("gives a 2nd round 24 hours and a 3rd or later round 12 hours", () => {
    expect(cycleHours(1)).toBeNull();
    expect(cycleHours(2)).toBe(24);
    expect(cycleHours(3)).toBe(12);
    expect(cycleHours(5)).toBe(12);
    expect([cycleRisk(1), cycleRisk(2), cycleRisk(4)]).toEqual(["standard", "high", "critical"]);
    expect([isRepeat(1), isRepeat(2), isRepeat(null)]).toEqual([false, true, false]);
  });
  it("only ever shortens the reply deadline", () => {
    const raised = Date.parse("2026-12-01T04:00:00Z"), h = 3600e3;
    expect(cycleDueAt(1, raised, raised + 48 * h)).toBe(raised + 48 * h);
    expect(cycleDueAt(2, raised, raised + 48 * h)).toBe(raised + 24 * h);
    expect(cycleDueAt(3, raised, raised + 48 * h)).toBe(raised + 12 * h);
    expect(cycleDueAt(2, raised, raised + 6 * h)).toBe(raised + 6 * h);
  });
  it("counts remaining reply time and marks overdue deadlines", () => {
    const now = Date.parse("2026-12-26T20:00:00Z");
    expect(queryCountdown("2026-12-27T08:00:00Z", now)).toBe("12h 0m to reply");
    expect(queryCountdown("2026-12-26T19:30:00Z", now)).toBe("Overdue by 30m");
    expect(queryCountdown(null, now)).toBe("Reply date not set");
  });
  it("labels the round for staff", () => {
    expect(cycleLabel(1)).toBe("1st query");
    expect(cycleLabel(2)).toBe("2nd query · 24h");
    expect(cycleLabel(3)).toBe("3rd query · 12h");
    expect(cycleLabel(11)).toBe("11th query · 12h");
  });
});
