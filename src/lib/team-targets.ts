// Pure rules for monthly team targets vs achievement. No database or browser access here.

export const METRICS = [
  { key: "cash", label: "Cash collected", money: true, column: "cash_target" },
  { key: "settled", label: "Claims settled", money: false, column: "settled_target" },
  { key: "recovered", label: "Recovered", money: true, column: "recovered_target" },
  { key: "appeals", label: "Appeals sent", money: false, column: "appeals_target" },
  { key: "followups", label: "Follow-ups", money: false, column: "followups_target" },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];
export type Numbers = Record<MetricKey, number>;
export type PaceState = "none" | "achieved" | "on_track" | "lagging";
export const PACE_LABEL: Record<PaceState, string> = { none: "No target", achieved: "Achieved", on_track: "On track", lagging: "Lagging" };
export const ZERO: Numbers = { cash: 0, settled: 0, recovered: 0, appeals: 0, followups: 0 };

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
export const isMonth = (m: string) => MONTH.test(m);
const daysIn = (m: string) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y ?? 0, mo ?? 1, 0)).getUTCDate(); };

/** First day of the month and first day of the next one (exclusive end), as YYYY-MM-DD. */
export function monthRange(month: string) {
  const [y, mo] = month.split("-").map(Number);
  const next = new Date(Date.UTC(y ?? 0, mo ?? 1, 1)).toISOString().slice(0, 10);
  return { from: `${month}-01`, to: next };
}

/** How much of the month has passed on `today` (YYYY-MM-DD, India date): 0 before it starts, 1 once it is over. */
export function monthProgress(month: string, today: string) {
  const days = daysIn(month);
  const current = today.slice(0, 7);
  if (current < month) return { share: 0, daysLeft: days, days };
  if (current > month) return { share: 1, daysLeft: 0, days };
  const day = Number(today.slice(8, 10));
  return { share: day / days, daysLeft: days - day, days };
}

/** One target against its achievement. On track means at or ahead of where the month's elapsed share says it should be. */
export function pace(target: number, achieved: number, share: number) {
  if (!(target > 0)) return { state: "none" as PaceState, pct: null, expected: 0, remaining: 0 };
  const expected = target * share;
  const state: PaceState = achieved >= target ? "achieved" : achieved >= expected ? "on_track" : "lagging";
  return { state, pct: Math.round((achieved / target) * 100), expected, remaining: Math.max(target - achieved, 0) };
}

/** A person's overall position: lagging if any target lags, achieved only when every target is met. Score = average % of targets, each capped at 150. */
export function overall(targets: Numbers, achieved: Numbers, share: number) {
  const set = METRICS.map((m) => pace(targets[m.key], achieved[m.key], share)).filter((p) => p.state !== "none");
  if (!set.length) return { state: "none" as PaceState, score: null as number | null };
  const state: PaceState = set.some((p) => p.state === "lagging") ? "lagging" : set.every((p) => p.state === "achieved") ? "achieved" : "on_track";
  return { state, score: Math.round(set.reduce((s, p) => s + Math.min(p.pct ?? 0, 150), 0) / set.length) };
}

/** Ranking: people with targets first by score, then people without targets by cash collected. */
export function rank<T extends { score: number | null; achieved: Numbers; name: string }>(rows: T[]) {
  return [...rows].sort((a, b) =>
    Number(b.score !== null) - Number(a.score !== null) || (b.score ?? 0) - (a.score ?? 0) || b.achieved.cash - a.achieved.cash || a.name.localeCompare(b.name));
}

export const sumNumbers = (list: Numbers[]): Numbers =>
  list.reduce((t, n) => ({ cash: t.cash + n.cash, settled: t.settled + n.settled, recovered: t.recovered + n.recovered, appeals: t.appeals + n.appeals, followups: t.followups + n.followups }), { ...ZERO });
