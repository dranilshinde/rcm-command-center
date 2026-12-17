import { outstandingAmount } from "./rcm-definitions";

/** Used when a hospital has not saved its own limit. */
export const PLATFORM_LIMIT = { minAmount: 1500, excludeCopay: false, replyDays: 15 } as const;

export type ContestRule = { id?: string; hospital_id: string; insurer_id: string | null; tpa_id: string | null; min_amount: number | string; exclude_copay: boolean | null; reply_days: number | null };
export type LimitSource = "tpa" | "insurer" | "hospital" | "platform";
export type ResolvedLimit = { minAmount: number; excludeCopay: boolean; replyDays: number; source: LimitSource };

/** Most specific wins: this hospital's TPA limit, then its insurer limit, then its own default, then the platform default.
 *  Co-pay handling and reply days always come from the hospital's own default so payer rows only ever change the amount. */
export function resolveLimit(rules: ContestRule[], hospitalId: string, insurerId: string | null, tpaId: string | null): ResolvedLimit {
  const mine = rules.filter((r) => r.hospital_id === hospitalId);
  const base = mine.find((r) => !r.insurer_id && !r.tpa_id);
  const tpa = tpaId ? mine.find((r) => r.tpa_id === tpaId) : undefined;
  const insurer = insurerId ? mine.find((r) => r.insurer_id === insurerId) : undefined;
  const hit = tpa ?? insurer ?? base;
  return {
    minAmount: hit ? Number(hit.min_amount) : PLATFORM_LIMIT.minAmount,
    excludeCopay: base?.exclude_copay ?? PLATFORM_LIMIT.excludeCopay,
    replyDays: base?.reply_days ?? PLATFORM_LIMIT.replyDays,
    source: tpa ? "tpa" : insurer ? "insurer" : base ? "hospital" : "platform",
  };
}

type Money = number | string | null;
export type DeskClaim = { approved_amount?: Money; settled_amount?: Money; tds_amount?: Money; adjusted_amount?: Money; copay?: Money };

/** What the payer still owes on the claim today: approved − received − TDS − adjustments, optionally less the patient's co-pay. */
export function disputedAmount(claim: DeskClaim, excludeCopay: boolean) {
  const gap = outstandingAmount(claim);
  return excludeCopay ? Math.max(gap - Number(claim.copay ?? 0), 0) : gap;
}

export type DeskState = "contest" | "below" | "in_contest" | "reply_overdue" | "closed";
export const DESK_STATE_LABEL: Record<DeskState, string> = {
  contest: "Contest now", below: "Below limit", in_contest: "Contest sent", reply_overdue: "Reply overdue", closed: "Closed",
};

const DAY = 86_400_000;
/** `today` and `appealDate` are YYYY-MM-DD. A contest is overdue once more than `replyDays` have passed since it was sent. */
export function deskState(status: string, disputed: number, limit: ResolvedLimit, appealDate: string | null, today: string): { state: DeskState; daysWaiting: number | null } {
  if (status === "appealed") {
    const sent = appealDate ? Date.parse(`${appealDate}T00:00:00Z`) : NaN;
    const daysWaiting = Number.isNaN(sent) ? null : Math.max(Math.floor((Date.parse(`${today}T00:00:00Z`) - sent) / DAY), 0);
    return { state: daysWaiting !== null && daysWaiting > limit.replyDays ? "reply_overdue" : "in_contest", daysWaiting };
  }
  if (status !== "open") return { state: "closed", daysWaiting: null };
  return { state: disputed > 0 && disputed >= limit.minAmount ? "contest" : "below", daysWaiting: null };
}

export type DeskRowLike = { state: DeskState; disputed: number; recovered: number };
export function deskStats(rows: DeskRowLike[]) {
  const of = (...s: DeskState[]) => rows.filter((r) => s.includes(r.state));
  const sum = (list: DeskRowLike[]) => list.reduce((t, r) => t + r.disputed, 0);
  const contest = of("contest"), below = of("below"), flying = of("in_contest", "reply_overdue");
  return {
    contestCount: contest.length, contestAmount: sum(contest),
    belowCount: below.length, belowAmount: sum(below),
    inContestCount: flying.length, inContestAmount: sum(flying), overdueCount: of("reply_overdue").length,
    recovered: rows.reduce((t, r) => t + r.recovered, 0),
  };
}
