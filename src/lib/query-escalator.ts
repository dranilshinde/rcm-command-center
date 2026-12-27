// Repeat payer query rules. Pure and tested. The database trigger set_query_cycle() applies the same
// rules on every insert (claim page and reviewed payer emails), so keep both in step.

export type QueryRisk = "standard" | "high" | "critical";

const THIRD = /\b(3rd|third|4th|fourth|5th|fifth|final)\s+(query|deficiency|reminder|clarification)\b|repeated\s+deficienc|compliance\s+pending\s+again/i;
const SECOND = /\b(2nd|second)\s+(query|deficiency|reminder|clarification)\b|\bre-?quer(y|ied)\b|re-?clarification|still\s+pending|(required|needed|sought)\s+again|\bre-?raised\b/i;

/** Round suggested by the payer's own wording: 3 = third or final, 2 = second, 1 = nothing says it is a repeat. */
export function detectCycleFromText(text: string | null | undefined): 1 | 2 | 3 {
  const t = text ?? "";
  return THIRD.test(t) ? 3 : SECOND.test(t) ? 2 : 1;
}

/** The round that counts: the highest of earlier queries on the claim + 1, the payer's wording and what staff chose. */
export function effectiveCycle(priorQueries: number, text: string | null | undefined, chosen = 1): number {
  return Math.max(1, Math.floor(priorQueries) + 1, detectCycleFromText(text), Math.floor(chosen) || 1);
}

/** Reply window for a repeat round; null means the hospital's normal query-reply time applies. */
export const cycleHours = (cycle: number): number | null => (cycle >= 3 ? 12 : cycle === 2 ? 24 : null);
export const cycleRisk = (cycle: number): QueryRisk => (cycle >= 3 ? "critical" : cycle === 2 ? "high" : "standard");
export const isRepeat = (cycle: number | null | undefined) => Number(cycle ?? 1) >= 2;

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
/** "2nd query · 24h" for repeat rounds, "1st query" otherwise. */
export function cycleLabel(cycle: number | null | undefined) {
  const n = Math.max(1, Number(cycle ?? 1)), h = cycleHours(n);
  return `${ordinal(n)} query${h ? ` · ${h}h` : ""}`;
}

/** Reply deadline: never later than the repeat-round window counted from when the query was raised. */
export function cycleDueAt(cycle: number, raisedAtMs: number, normalDueMs: number) {
  const h = cycleHours(cycle);
  return h ? Math.min(normalDueMs, raisedAtMs + h * 3600e3) : normalDueMs;
}

/** Time left at the moment the view is loaded; it never changes the saved deadline. */
export function queryCountdown(dueAt: string | null | undefined, now: number): string {
  if (!dueAt || !Number.isFinite(Date.parse(dueAt))) return "Reply date not set";
  const diff = Date.parse(dueAt) - now;
  const minutes = Math.ceil(Math.abs(diff) / 60000);
  const time = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  return diff <= 0 ? `Overdue by ${time}` : `${time} to reply`;
}
