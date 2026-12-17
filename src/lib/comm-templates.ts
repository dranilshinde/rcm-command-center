// Communication templates: one placeholder list drives the editor, the preview and the checks.
import { indianDate, inr, outstandingAmount } from "./rcm-definitions";

export const PLACEHOLDERS = {
  hospital: "Hospital name",
  tpa: "TPA, or the insurer when there is no TPA",
  insurer: "Insurer name",
  claim: "Our claim number",
  payer_claim_no: "Payer's claim number",
  patient: "Patient name",
  claimed: "Claimed amount",
  approved: "Approved amount",
  outstanding: "Outstanding amount",
  days: "Days since submission",
  submitted_on: "Submission date",
  today: "Today's date",
  sender: "Your name",
  claim_count: "Number of pending claims (bulk reminders)",
  total_pending: "Total pending amount (bulk reminders)",
  oldest_days: "Age of the oldest pending claim (bulk reminders)",
} as const;
export type Placeholder = keyof typeof PLACEHOLDERS;
export type MergeValues = Partial<Record<Placeholder, string>>;

export const TEMPLATE_CATEGORIES = { followup: "Follow-up", query: "Query", payment: "Payment", escalation: "Escalation", general: "General" } as const;
export const CHANNELS = { email: "Email", whatsapp: "WhatsApp", phone: "Phone call", portal: "Payer portal", letter: "Letter / courier" } as const;
export type Channel = keyof typeof CHANNELS;

const TOKEN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;
const known = (k: string): k is Placeholder => k in PLACEHOLDERS;

/** Placeholders in the text that the app does not know, e.g. a typo like {{hosptial}}. */
export function unknownTokens(text: string): string[] {
  return [...new Set([...text.matchAll(TOKEN)].map((m) => (m[1] ?? "").toLowerCase()).filter((k) => !known(k)))];
}

/** Fills known placeholders; ones without a value stay visible and are reported so nothing blank is sent. */
export function renderTemplate(text: string, values: MergeValues): { text: string; missing: Placeholder[] } {
  const missing = new Set<Placeholder>();
  const out = text.replace(TOKEN, (whole, raw: string) => {
    const k = raw.toLowerCase();
    if (!known(k)) return whole;
    const v = values[k]?.trim();
    if (!v) { missing.add(k); return `{{${k}}}`; }
    return v;
  });
  return { text: out, missing: [...missing] };
}

export const SAMPLE_VALUES: Record<Placeholder, string> = {
  hospital: "Sample Hospital", tpa: "Sample TPA", insurer: "Sample Insurer", claim: "RCM-2026-000001", payer_claim_no: "TPA/123456",
  patient: "Sample Patient", claimed: "₹1,20,000", approved: "₹1,00,000", outstanding: "₹28,000", days: "42", submitted_on: "01-11-2026", today: "16-12-2026", sender: "Insurance Desk",
  claim_count: "12", total_pending: "₹8,40,000", oldest_days: "64",
};

type ClaimFacts = {
  claim_code: string; external_claim_no?: string | null; claimed_amount?: number | null; approved_amount?: number | null;
  settled_amount?: number | null; tds_amount?: number | null; adjusted_amount?: number | null; document_submitted_at?: string | null;
};

/** Values for one claim; outstanding uses the shared definition so letters agree with every page. */
export function claimMergeValues(c: ClaimFacts, names: { hospital?: string | null; tpa?: string | null; insurer?: string | null; patient?: string | null; sender?: string | null }, now = new Date()): MergeValues {
  const v: MergeValues = { claim: c.claim_code, claimed: inr(c.claimed_amount), approved: inr(c.approved_amount), outstanding: inr(outstandingAmount(c)), today: indianDate(now) };
  if (c.external_claim_no) v.payer_claim_no = c.external_claim_no;
  if (c.document_submitted_at) {
    v.submitted_on = indianDate(c.document_submitted_at);
    const from = new Date(c.document_submitted_at.length === 10 ? `${c.document_submitted_at}T00:00:00` : c.document_submitted_at);
    v.days = String(Math.max(Math.floor((now.getTime() - from.getTime()) / 86_400_000), 0));
  }
  if (names.hospital) v.hospital = names.hospital;
  const payer = names.tpa || names.insurer;
  if (payer) v.tpa = payer;
  if (names.insurer) v.insurer = names.insurer;
  if (names.patient) v.patient = names.patient;
  if (names.sender) v.sender = names.sender;
  return v;
}

export const mailtoLink = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
