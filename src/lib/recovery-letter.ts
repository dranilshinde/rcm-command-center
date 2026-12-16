// Builds the de-identified brief for a denial appeal or short-payment dispute letter.
// Claim numbers and bank references become tokens; the caller restores them after drafting.
import { DENIAL_CATEGORIES, inr, indianDate, outstandingAmount } from "./rcm-definitions";

export const LETTER_LEVELS = {
  l1: "First appeal — TPA / claims team",
  l2: "Escalation — insurer grievance officer",
  l3: "Final notice before Ombudsman",
} as const;
export type LetterLevel = keyof typeof LETTER_LEVELS;

export type LetterCase = {
  kind: string; category: string; atStake: number | string | null; recovered: number | string | null;
  claimCode: string; externalClaimNo?: string | null; hospital?: string | null; payer?: string | null;
  claimed?: number | string | null; approved?: number | string | null; settled?: number | string | null; tds?: number | string | null; adjusted?: number | string | null;
  payments: { amount: number | string | null; tds: number | string | null; utr: string | null; date: string | null }[];
};

export const letterTitle = (kind: string) => (kind === "denial" ? "Denial appeal letter" : "Short-payment dispute letter");

export function letterBrief(c: LetterCase, level: LetterLevel, reason: string, notes: string, enclosures: string[]) {
  const tokens: Record<string, string> = { "[CLAIM_NO]": c.claimCode };
  if (c.externalClaimNo) tokens["[PAYER_CLAIM_NO]"] = c.externalClaimNo;
  const pays = c.payments.map((p, i) => {
    let ref = "no bank reference recorded";
    if (p.utr) { tokens[`[UTR_${i + 1}]`] = p.utr; ref = `UTR [UTR_${i + 1}]`; }
    return `- ${indianDate(p.date)}: received ${inr(Number(p.amount ?? 0))}, TDS ${inr(Number(p.tds ?? 0))}, ${ref}`;
  });
  const balance = outstandingAmount({ approved_amount: c.approved ?? null, settled_amount: c.settled ?? null, tds_amount: c.tds ?? null, adjusted_amount: c.adjusted ?? null });
  const stake = Math.max(Number(c.atStake ?? 0) - Number(c.recovered ?? 0), 0);
  const input = [
    `Letter type: ${letterTitle(c.kind)}`,
    `Addressed to: ${LETTER_LEVELS[level]}`,
    `Hospital: ${c.hospital ?? "[TO BE FILLED BY HOSPITAL]"}`,
    `Payer: ${c.payer ?? "[TO BE FILLED BY HOSPITAL]"}`,
    `Patient: [PATIENT]`,
    `Hospital claim no: [CLAIM_NO]${c.externalClaimNo ? " · Payer claim no: [PAYER_CLAIM_NO]" : ""}`,
    `Category on record: ${DENIAL_CATEGORIES[c.category] ?? c.category}`,
    `Figures on record: billed ${inr(Number(c.claimed ?? 0))}; approved ${inr(Number(c.approved ?? 0))}; received ${inr(Number(c.settled ?? 0))}; TDS ${inr(Number(c.tds ?? 0))}; agreed adjustments ${inr(Number(c.adjusted ?? 0))}`,
    c.kind === "denial" ? `Amount under appeal: ${inr(stake)}` : `Unpaid balance disputed: ${inr(balance > 0 ? balance : stake)}`,
    `Payments received:\n${pays.length ? pays.join("\n") : "- none recorded"}`,
    `Payer's stated reason:\n${reason.trim() || "not stated by payer"}`,
    `Hospital's points:\n${notes.trim() || "none given"}`,
    `Enclosures confirmed by staff: ${enclosures.length ? enclosures.join("; ") : "none confirmed"}`,
  ].join("\n");
  return { input, tokens };
}

export const LETTER_ENCLOSURES = ["Discharge summary", "Final bill with break-up", "Pre-authorisation approval", "Investigation reports", "Indoor case papers", "Treating doctor's certificate", "Payment advice / settlement letter"];
