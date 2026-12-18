import { describe, expect, it } from "vitest";
import { ZERO, isWeekStart, mondayOf, monthProgress, monthRange, overall, pace, rank, sumNumbers, weekProgress, weekRange, weeklyShare } from "../team-targets";

describe("team targets vs achievement", () => {
  it("covers exactly one calendar month, including December", () => {
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01" });
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-03-01" });
  });

  it("measures how much of the month has passed", () => {
    expect(monthProgress("2026-12", "2026-12-18")).toMatchObject({ daysLeft: 13, days: 31 });
    expect(monthProgress("2026-12", "2026-12-18").share).toBeCloseTo(18 / 31);
    expect(monthProgress("2026-11", "2026-12-18")).toMatchObject({ share: 1, daysLeft: 0 });
    expect(monthProgress("2027-01", "2026-12-18")).toMatchObject({ share: 0, daysLeft: 31 });
  });

  it("marks a target achieved, on track or lagging against the mid-month pace", () => {
    expect(pace(100000, 100000, 0.5)).toMatchObject({ state: "achieved", pct: 100, remaining: 0 });
    expect(pace(100000, 50000, 0.5)).toMatchObject({ state: "on_track", pct: 50, remaining: 50000 });
    expect(pace(100000, 49999, 0.5)).toMatchObject({ state: "lagging", expected: 50000 });
    expect(pace(100000, 60000, 1)).toMatchObject({ state: "lagging", pct: 60 });
  });

  it("shows no pace where no target was set", () => {
    expect(pace(0, 75000, 0.5)).toMatchObject({ state: "none", pct: null });
    expect(overall(ZERO, { ...ZERO, cash: 75000 }, 0.5)).toEqual({ state: "none", score: null });
  });

  it("calls a person lagging if any one target lags, and achieved only when all are met", () => {
    const targets = { ...ZERO, cash: 100000, followups: 40 };
    expect(overall(targets, { ...ZERO, cash: 120000, followups: 10 }, 0.5)).toEqual({ state: "lagging", score: 73 });
    expect(overall(targets, { ...ZERO, cash: 120000, followups: 20 }, 0.5).state).toBe("on_track");
    expect(overall(targets, { ...ZERO, cash: 120000, followups: 40 }, 0.5)).toEqual({ state: "achieved", score: 110 });
  });

  it("caps one runaway target at 150% so it cannot hide a missed one", () => {
    expect(overall({ ...ZERO, cash: 1000, appeals: 10 }, { ...ZERO, cash: 900000, appeals: 0 }, 1).score).toBe(75);
  });

  it("ranks people with targets by score, then the rest by cash collected", () => {
    const row = (name: string, score: number | null, cash: number) => ({ name, score, achieved: { ...ZERO, cash } });
    expect(rank([row("No target, big cash", null, 900000), row("B", 80, 10), row("A", 95, 5), row("No target, small", null, 100)]).map((r) => r.name))
      .toEqual(["A", "B", "No target, big cash", "No target, small"]);
  });

  it("adds up a team's numbers", () => {
    expect(sumNumbers([{ ...ZERO, cash: 10, appeals: 1 }, { ...ZERO, cash: 5, followups: 3 }])).toEqual({ cash: 15, settled: 0, recovered: 0, appeals: 1, followups: 3 });
  });

  it("runs scorecard weeks Monday to Sunday, across month and year ends", () => {
    expect(mondayOf("2026-12-18")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(weekRange("2026-12-28")).toEqual({ from: "2026-12-28", to: "2027-01-04", prevFrom: "2026-12-21" });
    expect(isWeekStart("2026-12-14")).toBe(true);
    expect(isWeekStart("2026-12-15")).toBe(false);
  });

  it("measures how much of the week has passed", () => {
    expect(weekProgress("2026-12-14", "2026-12-18")).toEqual({ share: 5 / 7, daysLeft: 2, days: 7 });
    expect(weekProgress("2026-12-14", "2026-12-21")).toMatchObject({ share: 1, daysLeft: 0 });
    expect(weekProgress("2026-12-21", "2026-12-18")).toMatchObject({ share: 0, daysLeft: 7 });
  });

  it("takes one week's share of the monthly target, rounding counts up", () => {
    expect(weeklyShare({ ...ZERO, cash: 310000, followups: 40, appeals: 1 }, "2026-12")).toEqual({ cash: 70000, settled: 0, recovered: 0, appeals: 1, followups: 10 });
    expect(weeklyShare({ ...ZERO, cash: 280000 }, "2026-02").cash).toBe(70000);
  });
});
