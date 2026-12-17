// Pending-claim reminders to TPAs/insurers: one batch per payer, one CSV per batch. Pure, so page, send and schedule agree.
import { RECEIVABLE_STATUSES, indianDate, inr, outstandingAmount } from "./rcm-definitions";
import type { MergeValues } from "./comm-templates";

export type PendingClaim = {
  id: string; claim_code: string; external_claim_no: string | null; status: string;
  claim_date: string | null; document_submitted_at: string | null;
  claimed_amount: number | null; approved_amount: number | null; settled_amount: number | null; tds_amount: number | null; adjusted_amount: number | null;
  payerKey: string | null; payerName: string | null;
};
export type BatchClaim = PendingClaim & { days: number; pending: number };
export type ReminderBatch = { payerKey: string; payerName: string; claims: BatchClaim[]; count: number; total: number; oldestDays: number };

const IST = 19_800_000;
const dayStart = (v: string) => Date.parse(v.length === 10 ? `${v}T00:00:00+05:30` : v);
/** Money the payer still has to act on: the approved balance once approved, otherwise the billed amount awaiting a decision. */
export const pendingAmount = (c: PendingClaim) => (Number(c.approved_amount ?? 0) > 0 ? outstandingAmount(c) : Number(c.claimed_amount ?? 0));

/** Groups receivable claims by payer. A claim is included when money is still pending and it has waited at least minDays since submission. */
export function buildBatches(claims: PendingClaim[], now: number, minDays: number): { batches: ReminderBatch[]; unassigned: number } {
  const map = new Map<string, ReminderBatch>();
  let unassigned = 0;
  for (const c of claims) {
    if (!RECEIVABLE_STATUSES.includes(c.status)) continue;
    const since = c.document_submitted_at ?? c.claim_date;
    if (!since) continue;
    const days = Math.max(Math.floor((now - dayStart(since)) / 86_400_000), 0);
    const pending = pendingAmount(c);
    if (pending <= 0 || days < minDays) continue;
    if (!c.payerKey || !c.payerName) { unassigned++; continue; }
    const b = map.get(c.payerKey) ?? { payerKey: c.payerKey, payerName: c.payerName, claims: [], count: 0, total: 0, oldestDays: 0 };
    b.claims.push({ ...c, days, pending }); b.count++; b.total += pending; b.oldestDays = Math.max(b.oldestDays, days);
    map.set(c.payerKey, b);
  }
  const batches = [...map.values()].sort((a, b) => b.total - a.total || a.payerName.localeCompare(b.payerName));
  for (const b of batches) b.claims.sort((x, y) => y.days - x.days || x.claim_code.localeCompare(y.claim_code));
  return { batches, unassigned };
}

export const CSV_HEADERS = ["Hospital Claim No", "Payer Claim No", "Submitted On", "Claimed INR", "Approved INR", "Settled INR", "TDS INR", "Pending INR", "Age (days)", "Status"] as const;
// A cell starting with = + - @ would run as a formula when the payer opens the sheet; a leading apostrophe keeps it text.
const cell = (v: string | number) => {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const num = (n: number | null) => Math.round(Number(n ?? 0));
/** Claim schedule attached to the reminder. No patient names or clinical details: the payer identifies each claim by number. */
export function pendingCsv(batch: ReminderBatch): string {
  const rows = batch.claims.map((c) => [
    c.claim_code, c.external_claim_no ?? "", indianDate(c.document_submitted_at ?? c.claim_date), num(c.claimed_amount), num(c.approved_amount),
    num(c.settled_amount), num(c.tds_amount), num(c.pending), c.days, c.status.replace(/_/g, " "),
  ]);
  return [CSV_HEADERS as readonly (string | number)[], ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
export const csvFileName = (payerName: string, date: string) => `pending-claims-${payerName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "payer"}-${date}.csv`;

export const DEFAULT_REMINDER = {
  subject: "Pending claims — {{hospital}} — {{claim_count}} claims, {{total_pending}}",
  body: "Dear {{tpa}} team,\n\nPlease find attached the list of {{claim_count}} claims from {{hospital}} that are pending with you as on {{today}}. The total pending amount is {{total_pending}} and the oldest claim has been pending for {{oldest_days}} days.\n\nWe request you to share the current status of each claim and the expected payment date.\n\nRegards,\n{{sender}}\n{{hospital}}",
};
export function batchValues(batch: ReminderBatch, names: { hospital: string; sender: string }, now: number): MergeValues {
  return { hospital: names.hospital, sender: names.sender, tpa: batch.payerName, claim_count: String(batch.count), total_pending: inr(batch.total), oldest_days: String(batch.oldestDays), today: indianDate(new Date(now + IST).toISOString().slice(0, 10)) };
}

export const WEEKDAYS = { 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 7: "Sun" } as const;
/** Weekday in India (1 = Monday … 7 = Sunday), whatever the server's own clock zone. */
export const istWeekday = (now: number) => new Date(now + IST).getUTCDay() || 7;
export const dueToday = (sendDays: number[], now: number) => sendDays.includes(istWeekday(now));

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
/** Splits a contact field that may hold several addresses; anything that is not a plain address is dropped. */
export const emailList = (raw: string | null | undefined) => [...new Set((raw ?? "").split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter((s) => s.length <= 254 && EMAIL.test(s)))];

const b64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));
const header = (v: string) => (/^[\x20-\x7E]*$/.test(v) ? v : `=?UTF-8?B?${b64(v)}?=`);
const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ").trim();
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export type ReminderMail = { to: string[]; cc: string[]; subject: string; text: string; fileName: string; csv: string };

/** Gmail wants one base64url RFC 2822 message: text + HTML alternatives and the CSV as an attachment. */
export function gmailRaw(m: ReminderMail, boundary: string): string {
  const alt = `${boundary}-alt`;
  const lines = [
    `To: ${m.to.join(", ")}`, ...(m.cc.length ? [`Cc: ${m.cc.join(", ")}`] : []), `Subject: ${header(oneLine(m.subject))}`, "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`, "",
    `--${boundary}`, `Content-Type: multipart/alternative; boundary="${alt}"`, "",
    `--${alt}`, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", ...(b64(m.text).match(/.{1,76}/g) ?? []),
    `--${alt}`, 'Content-Type: text/html; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", ...(b64(`<div style="font-family:Arial,sans-serif;font-size:14px">${escapeHtml(m.text).replace(/\r?\n/g, "<br>")}</div>`).match(/.{1,76}/g) ?? []),
    `--${alt}--`,
    `--${boundary}`, `Content-Type: text/csv; charset="UTF-8"; name="${m.fileName}"`, `Content-Disposition: attachment; filename="${m.fileName}"`, "Content-Transfer-Encoding: base64", "", ...(b64(m.csv).match(/.{1,76}/g) ?? []),
    `--${boundary}--`,
  ];
  return b64(lines.join("\r\n")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** Outlook takes JSON with the CSV as a file attachment. */
export function outlookPayload(m: ReminderMail) {
  const addr = (a: string) => ({ emailAddress: { address: a } });
  return { saveToSentItems: true, message: {
    subject: oneLine(m.subject), body: { contentType: "Text", content: m.text }, toRecipients: m.to.map(addr), ccRecipients: m.cc.map(addr),
    attachments: [{ "@odata.type": "#microsoft.graph.fileAttachment", name: m.fileName, contentType: "text/csv", contentBytes: b64(m.csv) }],
  } };
}
