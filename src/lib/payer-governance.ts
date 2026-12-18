// Pure payer governance rules: the A–D payer grade and the contract expiry countdown. No database access here.

export const SCORE_MIN_CLAIMS = 5;
export const SCORE_WINDOW_DAYS = 365;
/** A payer is graded only on claims it has finished deciding; claims still in process would unfairly lower the grade. */
export const CONCLUDED_STATUSES = ["settled", "closed", "denied", "short_paid"];

type Num = number | string | null | undefined;
export type ScoreClaim = {
  status: string; claimed_amount: Num; approved_amount: Num; settled_amount: Num; tds_amount: Num;
  document_submitted_at: string | null; payment_date: string | null;
};
const n = (v: Num) => Number(v ?? 0);

const GRADE_LABEL = { A: "Premier partner", B: "Standard payer", C: "High-friction payer", D: "Critical — review terms" } as const;
export type Grade = keyof typeof GRADE_LABEL;

/** Realisation 60 points, deductions 25, payment speed 15. Without payment dates the grade uses the first two only. */
export function scorePayer(claims: ScoreClaim[]) {
  const done = claims.filter((c) => CONCLUDED_STATUSES.includes(c.status));
  const billed = done.reduce((s, c) => s + n(c.claimed_amount), 0);
  if (done.length < SCORE_MIN_CLAIMS || billed <= 0) return { graded: false as const, concluded: done.length };
  // TDS is a tax credit the hospital keeps, so it counts as realised.
  const realised = done.reduce((s, c) => s + n(c.settled_amount) + n(c.tds_amount), 0);
  const deducted = done.reduce((s, c) => s + Math.max(n(c.claimed_amount) - n(c.approved_amount), 0), 0);
  const days = done.filter((c) => (c.status === "settled" || c.status === "closed") && c.document_submitted_at && c.payment_date)
    .map((c) => (Date.parse(c.payment_date ?? "") - Date.parse(c.document_submitted_at ?? "")) / 864e5)
    .filter((d) => Number.isFinite(d) && d >= 0);
  const realisation = (realised / billed) * 100;
  const deduction = (deducted / billed) * 100;
  const averageDays = days.length ? days.reduce((s, d) => s + d, 0) / days.length : null;
  const points = {
    realisation: realisation >= 92 ? 60 : realisation >= 85 ? 45 : realisation >= 75 ? 30 : 10,
    deduction: deduction <= 5 ? 25 : deduction <= 10 ? 18 : deduction <= 15 ? 10 : 0,
    speed: averageDays === null ? null : averageDays <= 15 ? 15 : averageDays <= 30 ? 10 : averageDays <= 45 ? 5 : 0,
  };
  const score = points.speed === null
    ? Math.round(((points.realisation + points.deduction) / 85) * 100)
    : points.realisation + points.deduction + points.speed;
  const grade: Grade = score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : "D";
  return { graded: true as const, grade, label: GRADE_LABEL[grade], score, concluded: done.length, realisation, deduction, averageDays, daysSample: days.length, points };
}
export type PayerScore = ReturnType<typeof scorePayer>;

export const CONTRACT_STATUS: Record<string, string> = {
  active: "Active", under_renewal: "Under renewal", notice_period: "Notice period", suspended: "Suspended", ended: "Ended",
};
export const MEETING_TYPES: Record<string, string> = {
  review: "Performance review", tariff_negotiation: "Tariff negotiation", aged_recovery: "Aged recovery", dispute_escalation: "Dispute escalation",
};

export type WatchLevel = "ended" | "expired" | "urgent" | "critical" | "review" | "safe";
export type ContractDates = { expiry_date: string; tariff_review_date: string | null; notice_days: number; status: string };

const dayGap = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
const levelFor = (days: number): WatchLevel => (days < 0 ? "expired" : days <= 30 ? "urgent" : days <= 60 ? "critical" : days <= 90 ? "review" : "safe");
const RANK: Record<WatchLevel, number> = { ended: 5, safe: 4, review: 3, critical: 2, urgent: 1, expired: 0 };
const plural = (d: number) => `${d} day${d === 1 ? "" : "s"}`;

/** 90 / 60 / 30-day alerts before the contract expires or its tariff review date arrives. `today` is YYYY-MM-DD (IST). */
export function contractWatch(c: ContractDates, today: string) {
  const daysLeft = dayGap(today, c.expiry_date);
  const noticeBy = new Date(Date.parse(c.expiry_date) - c.notice_days * 864e5).toISOString().slice(0, 10);
  if (c.status === "ended") return { level: "ended" as WatchLevel, daysLeft, reviewDays: null, noticeBy, label: "Ended", alert: false };
  const review = c.tariff_review_date ? dayGap(today, c.tariff_review_date) : null;
  const reviewDays = review !== null && review >= 0 ? review : null;
  let level = levelFor(daysLeft);
  let label = daysLeft < 0 ? `Expired ${plural(-daysLeft)} ago` : daysLeft === 0 ? "Expires today" : `Expires in ${plural(daysLeft)}`;
  if (reviewDays !== null && RANK[levelFor(reviewDays)] < RANK[level]) {
    level = levelFor(reviewDays);
    label = reviewDays === 0 ? "Tariff review due today" : `Tariff review in ${plural(reviewDays)}`;
  }
  return { level, daysLeft, reviewDays, noticeBy, label, alert: level === "expired" || level === "urgent" };
}
export type ContractWatch = ReturnType<typeof contractWatch>;

/** A promise is overdue when it is still pending after its promised date. */
export const commitmentOverdue = (c: { status: string; due_date: string | null }, today: string) =>
  c.status === "pending" && c.due_date !== null && c.due_date < today;

export const istToday = (now = Date.now()) => new Date(now + 19_800_000).toISOString().slice(0, 10);
