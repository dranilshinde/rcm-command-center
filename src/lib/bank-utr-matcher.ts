/** Multi-claim bank UTR matcher: groups same-hospital payments by UTR, extracts narration tokens,
 * and falls back to unambiguous 8-character suffix matching for truncated bank references. */

export type MatchablePayment = {
  id: string;
  claim_id: string;
  hospital_id: string;
  amount: number;
  utr_number: string | null;
};

export type MatchableReceipt = {
  hospital_id: string;
  amount: number;
  utr_number?: string | null;
  narration?: string | null;
};

export type UtrMatchStatus = "matched" | "short_paid" | "overpaid";

export type UtrMatchResult = {
  matchedUtr: string;
  payments: MatchablePayment[];
  claimIds: string[];
  groupTotal: number;
  variance: number;
  matchStatus: UtrMatchStatus;
};

type HospitalBucket = {
  byUtr: Map<string, MatchablePayment[]>;
  bySuffix: Map<string, Set<string>>;
};

export type UtrIndex = Map<string, HospitalBucket>;

export function normUtr(value: string | null | undefined): string {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function splitUtrs(value: string | null | undefined): string[] {
  if (!value) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of String(value).split(/[,;/|\s]+/)) {
    const k = normUtr(part);
    if (k.length >= 6 && !seen.has(k)) {
      seen.add(k);
      out.push(k);
    }
  }
  return out;
}

export function receiptTokens(utr: string | null | undefined, narration: string | null | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const k of splitUtrs(utr)) {
    seen.add(k);
    out.push(k);
  }
  const matches = String(narration ?? "").toUpperCase().match(/[A-Z0-9]{6,34}/g) ?? [];
  for (const raw of matches) {
    const k = normUtr(raw);
    if (k.length >= 6 && !seen.has(k)) {
      seen.add(k);
      out.push(k);
    }
  }
  return out;
}

export function buildUtrIndex(payments: MatchablePayment[]): UtrIndex {
  const index: UtrIndex = new Map();
  for (const p of payments) {
    const utrs = splitUtrs(p.utr_number);
    if (!utrs.length) continue;
    let bucket = index.get(p.hospital_id);
    if (!bucket) {
      bucket = { byUtr: new Map(), bySuffix: new Map() };
      index.set(p.hospital_id, bucket);
    }
    for (const u of utrs) {
      const list = bucket.byUtr.get(u);
      if (list) list.push(p);
      else bucket.byUtr.set(u, [p]);
      if (u.length >= 10) {
        const sfx = u.slice(-8);
        const set = bucket.bySuffix.get(sfx);
        if (set) set.add(u);
        else bucket.bySuffix.set(sfx, new Set([u]));
      }
    }
  }
  return index;
}

function findUnambiguousSuffixKey(token: string, bucket: HospitalBucket): string | null {
  if (token.length >= 10) {
    for (let i = 0; i + 8 <= token.length; i++) {
      const keys = bucket.bySuffix.get(token.slice(i, i + 8));
      if (!keys) continue;
      const contained = Array.from(keys).filter((k) => token.includes(k));
      if (contained.length === 1 && contained[0]) return contained[0];
    }
  }
  if (token.length >= 8) {
    const keys = bucket.bySuffix.get(token.slice(-8));
    if (keys) {
      const matches = Array.from(keys).filter((k) => k.endsWith(token) || token.endsWith(k));
      if (matches.length === 1 && matches[0]) return matches[0];
    }
  }
  return null;
}

export function matchReceiptToPayments(receipt: MatchableReceipt, index: UtrIndex): UtrMatchResult | null {
  const bucket = index.get(receipt.hospital_id);
  if (!bucket) return null;
  const tokens = receiptTokens(receipt.utr_number, receipt.narration);
  if (!tokens.length) return null;

  let matchedUtr: string | null = null;
  for (const t of tokens) {
    if (bucket.byUtr.has(t)) {
      matchedUtr = t;
      break;
    }
  }
  if (!matchedUtr) {
    for (const t of tokens) {
      const k = findUnambiguousSuffixKey(t, bucket);
      if (k) {
        matchedUtr = k;
        break;
      }
    }
  }
  if (!matchedUtr) return null;

  const group = bucket.byUtr.get(matchedUtr);
  if (!group?.length) return null;

  const groupTotal = Number(group.reduce((s, p) => s + Number(p.amount), 0).toFixed(2));
  const variance = Number((Number(receipt.amount) - groupTotal).toFixed(2));
  const matchStatus: UtrMatchStatus = Math.abs(variance) < 1 ? "matched" : variance < 0 ? "short_paid" : "overpaid";
  const claimIds = Array.from(new Set(group.map((p) => p.claim_id)));

  return { matchedUtr, payments: group, claimIds, groupTotal, variance, matchStatus };
}