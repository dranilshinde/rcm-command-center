/** Operational submission targets, not a prediction of payer rejection. */
export type FilingState = "overdue" | "critical" | "approaching" | "safe" | "unknown" | "submitted";
export type FilingCountdown = { state: FilingState; deadline: string | null; hoursLeft: number | null; label: string };
export function filingCountdown(discharge: string | null, hours: number, submitted: string | null, status: string, now: number): FilingCountdown {
  const empty = (state: FilingState, label: string): FilingCountdown => ({ state, label, deadline: null, hoursLeft: null });
  if (submitted || !["draft", "ready"].includes(status)) return empty("submitted", "No submission countdown");
  if (!discharge || !/^\d{4}-\d{2}-\d{2}$/.test(discharge) || !Number.isFinite(hours) || hours <= 0) return empty("unknown", "Discharge date / target missing");
  const start = Date.parse(`${discharge}T00:00:00+05:30`);
  if (!Number.isFinite(start) || new Date(start + 19800000).toISOString().slice(0, 10) !== discharge || start > now) return empty("unknown", "Check discharge date");
  const end = start + hours * 3600000;
  const left = (end - now) / 3600000;
  const state = left < 0 ? "overdue" : left <= 48 ? "critical" : left <= 120 ? "approaching" : "safe";
  const duration = Math.abs(left) < 24 ? `${Math.ceil(Math.abs(left))}h` : `${Math.ceil(Math.abs(left) / 24)}d`;
  return { state, deadline: new Date(end).toISOString(), hoursLeft: left, label: left < 0 ? `Overdue by ${duration}` : `${duration} left` };
}
export function filingOrder(a: FilingCountdown, b: FilingCountdown) {
  return (a.deadline ? Date.parse(a.deadline) : Infinity) - (b.deadline ? Date.parse(b.deadline) : Infinity);
}
