import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { appUserReconnectRequired, callAsAppUser } from "@/integrations/lovable/appUserConnector";
import { decryptConnectionKey } from "./connectionKeyCrypto.server";
import { MAILBOX_PROVIDERS, MAILBOX_SEND_SCOPES, type MailboxProvider } from "./mailbox-domain";
import { renderTemplate } from "./comm-templates";
import { RECEIVABLE_STATUSES } from "./rcm-definitions";
import { istDate } from "./daily-digest";
import { DEFAULT_REMINDER, batchValues, buildBatches, csvFileName, dueToday, emailList, gmailRaw, outlookPayload, pendingCsv, type PendingClaim, type ReminderBatch, type ReminderMail } from "./tpa-reminders";

type Client = SupabaseClient<Database>;
type Context = { supabase: Client; userId: string };
const GATEWAY = "https://connector-gateway.lovable.dev";
const PAGE = 500;
const DEFAULTS = { autoSend: false, sendDays: [1], minDays: 7, ccEmail: "", templateId: null as string | null };
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const sha256 = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");

async function assertAccess(context: Context, hospitalId: string) {
  const [{ data: allowed }, { data: hospital }, { data: isAdmin }] = await Promise.all([
    context.supabase.rpc("has_permission", { _user_id: context.userId, _module: "followups", _action: "VIEW" }),
    context.supabase.from("hospitals").select("id").eq("id", hospitalId).is("deleted_at", null).maybeSingle(),
    context.supabase.rpc("is_hospital_admin", { _user_id: context.userId, _hospital_id: hospitalId }),
  ]);
  if (!allowed || !hospital) throw new Error("This hospital's reminders are not available to you.");
  return { isAdmin: isAdmin === true };
}

async function loadSettings(sb: Client, hospitalId: string) {
  const { data } = await sb.from("tpa_reminder_settings").select("auto_send, send_days, min_days_pending, cc_email, template_id").eq("hospital_id", hospitalId).maybeSingle();
  return data ? { autoSend: data.auto_send, sendDays: data.send_days, minDays: data.min_days_pending, ccEmail: data.cc_email ?? "", templateId: data.template_id } : DEFAULTS;
}

/** The mailbox that may send for this hospital: connected, and its authorising administrator is still an active admin. */
async function sendingMailbox(hospitalId: string) {
  const sb = await admin();
  const { data } = await sb.from("app_user_connections").select("id, connector_id, email_address, user_id, connection_key_ciphertext").eq("hospital_id", hospitalId).eq("status", "connected").order("connector_id", { ascending: false });
  for (const row of data ?? []) {
    const [{ data: ownerAdmin }, { data: profile }] = await Promise.all([
      sb.rpc("is_hospital_admin", { _user_id: row.user_id, _hospital_id: hospitalId }),
      sb.from("profiles").select("status").eq("id", row.user_id).maybeSingle(),
    ]);
    if (ownerAdmin === true && profile?.status === "active") return { ...row, provider: row.connector_id as MailboxProvider };
  }
  return null;
}

/** Everything one hospital's reminders need. `reader` is the signed-in user's client on screen, or the service client for the schedule. */
async function prepare(reader: Client, hospitalId: string, senderId: string | null, now: number) {
  const sb = await admin();
  const settings = await loadSettings(reader, hospitalId);
  const [{ data: hospital }, { data: profile }] = await Promise.all([
    reader.from("hospitals").select("name").eq("id", hospitalId).is("deleted_at", null).maybeSingle(),
    senderId ? sb.from("profiles").select("full_name").eq("id", senderId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!hospital) throw new Error("This hospital is unavailable.");
  const claims: PendingClaim[] = [];
  const payers = new Map<string, { ins: string | null; tpa: string | null; fallback: string | null }>();
  // Every page is read: a reminder built from a capped sample would leave claims off the payer's list.
  for (let offset = 0; ; offset += PAGE) {
    const { data: rows, error } = await reader.from("claims")
      .select("id, claim_code, external_claim_no, status, claim_date, document_submitted_at, claimed_amount, approved_amount, settled_amount, tds_amount, adjusted_amount, admissions(insurer_id, tpa_id, insurers(name, support_email), tpas(name, support_email))")
      .eq("hospital_id", hospitalId).is("deleted_at", null).in("status", RECEIVABLE_STATUSES).order("id").range(offset, offset + PAGE - 1);
    if (error) throw new Error("Could not read every pending claim, so no reminder was prepared. Please try again.");
    for (const { admissions: a, ...c } of rows ?? []) {
      const payerKey = a?.tpa_id ? `tpa:${a.tpa_id}` : a?.insurer_id ? `ins:${a.insurer_id}` : null;
      if (payerKey && !payers.has(payerKey)) payers.set(payerKey, { ins: a?.insurer_id ?? null, tpa: a?.tpa_id ?? null, fallback: (a?.tpa_id ? a.tpas?.support_email : a?.insurers?.support_email) ?? null });
      claims.push({ ...c, payerKey, payerName: (a?.tpa_id ? a.tpas?.name : a?.insurers?.name) ?? null });
    }
    if ((rows?.length ?? 0) < PAGE) break;
  }
  const { batches, unassigned } = buildBatches(claims, now, settings.minDays);
  // Contacts come from the same database rule (pick_spoc) the follow-up engine uses; the payer's general address is the fallback.
  const contacts = new Map<string, { name: string | null; emails: string[] }>();
  await Promise.all(batches.map(async (b) => {
    const p = payers.get(b.payerKey);
    if (!p) return;
    const { data: spocId } = await sb.rpc("pick_spoc", { _hosp: hospitalId, _ins: p.ins as unknown as string, _tpa: p.tpa as unknown as string, _level: 1 });
    const { data: spoc } = spocId ? await sb.from("tpa_spocs").select("name, email").eq("id", spocId).maybeSingle() : { data: null };
    const emails = emailList(spoc?.email);
    contacts.set(b.payerKey, emails.length ? { name: spoc?.name ?? null, emails } : { name: null, emails: emailList(p.fallback) });
  }));
  let template: { id: string | null; name: string; subject: string; body: string } = { id: null, name: "Pending claims summary (built-in)", ...DEFAULT_REMINDER };
  if (settings.templateId) {
    const { data: t } = await sb.from("communication_templates").select("id, hospital_id, name, subject, body, is_active").eq("id", settings.templateId).maybeSingle();
    if (t && t.is_active && (t.hospital_id === null || t.hospital_id === hospitalId)) template = { id: t.id, name: t.name, subject: t.subject || DEFAULT_REMINDER.subject, body: t.body };
  }
  const names = { hospital: hospital.name, sender: profile?.full_name ?? "Insurance Desk" };
  const message = (b: ReminderBatch) => {
    const v = batchValues(b, names, now);
    const subject = renderTemplate(template.subject, v), body = renderTemplate(template.body, v);
    return { subject: subject.text, body: body.text, missing: [...new Set([...subject.missing, ...body.missing])] };
  };
  return { settings, batches, unassigned, contacts, template, message, today: istDate(now) };
}

export async function readReminders(context: Context, hospitalId: string) {
  const { isAdmin } = await assertAccess(context, hospitalId);
  const now = Date.now();
  const [prep, mailbox, { data: runs }] = await Promise.all([
    prepare(context.supabase, hospitalId, context.userId, now), sendingMailbox(hospitalId),
    context.supabase.from("tpa_reminder_runs").select("payer_key, run_date, status, created_at, error").eq("hospital_id", hospitalId).order("created_at", { ascending: false }).limit(300),
  ]);
  const done = (r: { status: string }) => r.status === "sent" || r.status === "recorded";
  return {
    isAdmin, settings: prep.settings, unassigned: prep.unassigned, templateName: prep.template.name,
    mailbox: mailbox ? { provider: MAILBOX_PROVIDERS[mailbox.provider].label, email: mailbox.email_address } : null,
    batches: prep.batches.map((b) => {
      const mine = (runs ?? []).filter((r) => r.payer_key === b.payerKey);
      const last = mine.find(done), latest = mine[0];
      return {
        payerKey: b.payerKey, payerName: b.payerName, count: b.count, total: b.total, oldestDays: b.oldestDays,
        contactName: prep.contacts.get(b.payerKey)?.name ?? null, recipients: prep.contacts.get(b.payerKey)?.emails ?? [], ...prep.message(b),
        lastSentAt: last?.created_at ?? null, doneToday: mine.some((r) => r.run_date === prep.today && (done(r) || r.status === "sending")),
        lastError: latest?.status === "failed" ? latest.error : null,
      };
    }),
  };
}

export async function saveReminderSettings(context: Context, input: { hospitalId: string; autoSend: boolean; sendDays: number[]; minDays: number; ccEmail: string; templateId: string | null }) {
  const cc = emailList(input.ccEmail);
  if (input.ccEmail.trim() && cc.length !== 1) return { ok: false as const, error: "Enter one valid CC email address, or leave it empty." };
  if (input.autoSend && !input.sendDays.length) return { ok: false as const, error: "Choose at least one day for automatic sending." };
  // Row-level security allows this write only for the hospital's administrators.
  const { data, error } = await context.supabase.from("tpa_reminder_settings").upsert({
    hospital_id: input.hospitalId, auto_send: input.autoSend, send_days: [...new Set(input.sendDays)].sort(), min_days_pending: input.minDays,
    cc_email: cc[0] ?? null, template_id: input.templateId, updated_by: context.userId, updated_at: new Date().toISOString(),
  }, { onConflict: "hospital_id" }).select("hospital_id");
  if (error || !data?.length) return { ok: false as const, error: "Only this hospital's administrators can change reminder settings." };
  return { ok: true as const };
}

export async function reminderCsv(context: Context, hospitalId: string, payerKey: string) {
  await assertAccess(context, hospitalId);
  const prep = await prepare(context.supabase, hospitalId, context.userId, Date.now());
  const batch = prep.batches.find((b) => b.payerKey === payerKey);
  if (!batch) throw new Error("This payer has no pending claims to list any more.");
  return { fileName: csvFileName(batch.payerName, prep.today), csv: pendingCsv(batch) };
}

class Reconnect extends Error {}
async function transmit(provider: MailboxProvider, key: string, mail: ReminderMail) {
  const init: RequestInit = provider === "google_mail"
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ raw: gmailRaw(mail, `rcm${crypto.randomUUID().replace(/-/g, "")}`) }) }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(outlookPayload(mail)) };
  const r = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: key, connectorId: provider, path: provider === "google_mail" ? "/gmail/v1/users/me/messages/send" : "/me/sendMail", init, requiredScopes: MAILBOX_SEND_SCOPES[provider] });
  if (await appUserReconnectRequired(r)) throw new Reconnect();
  if (!r.ok) {
    const text = await r.text();
    console.error(`Reminder send failed [${r.status}]: ${text}`);
    throw new Error(`The email provider refused the message [${r.status}].`);
  }
}

type Prep = Awaited<ReturnType<typeof prepare>>;
/** Sends (or, with mode "record", only records) one payer's reminder. The day's slot is claimed first so a payer never gets two in one day. */
async function deliver(hospitalId: string, prep: Prep, batch: ReminderBatch, opts: { mode: "send" | "record"; trigger: "manual" | "scheduled"; actor: string | null; secret: string | undefined }) {
  const sb = await admin();
  const contact = prep.contacts.get(batch.payerKey);
  const to = contact?.emails ?? [];
  const msg = prep.message(batch);
  if (msg.missing.length) return { ok: false as const, error: `The template has placeholders that bulk reminders cannot fill: ${msg.missing.map((m) => `{{${m}}}`).join(", ")}.` };
  if (opts.mode === "send" && !to.length) return { ok: false as const, error: "No email contact is saved for this payer. Add one under Payers first." };
  const mailbox = opts.mode === "send" ? await sendingMailbox(hospitalId) : null;
  if (opts.mode === "send" && (!mailbox || !opts.secret)) return { ok: false as const, error: "No hospital mailbox is connected for sending. Connect one under Hospital email, or send it yourself and press Record as sent." };
  const csv = pendingCsv(batch), fileName = csvFileName(batch.payerName, prep.today), fingerprint = await sha256(csv);
  const recipient = to.length ? to.join(", ") : batch.payerName;
  const actor = opts.actor ?? mailbox?.user_id ?? null;
  const { data: slot, error: slotError } = await sb.from("tpa_reminder_runs").insert({
    hospital_id: hospitalId, payer_key: batch.payerKey, payer_name: batch.payerName.slice(0, 200), run_date: prep.today, recipient: recipient.slice(0, 1000),
    claim_count: batch.count, total_pending: batch.total, csv_sha256: fingerprint, status: opts.mode === "send" ? "sending" : "recorded", trigger: opts.trigger, created_by: actor,
  }).select("id").maybeSingle();
  if (slotError?.code === "23505") return { ok: false as const, error: "A reminder to this payer was already sent or recorded today." };
  if (slotError || !slot) return { ok: false as const, error: "Could not start the reminder. Nothing was sent." };
  if (mailbox && opts.secret) {
    try {
      const cc = emailList(prep.settings.ccEmail).filter((a) => !to.includes(a));
      await transmit(mailbox.provider, await decryptConnectionKey(mailbox.connection_key_ciphertext, opts.secret), { to, cc, subject: msg.subject, text: msg.body, fileName, csv });
      await sb.from("tpa_reminder_runs").update({ status: "sent" }).eq("id", slot.id);
    } catch (e) {
      const error = e instanceof Reconnect ? "The mailbox has not allowed sending yet. Its administrator must press Reconnect under Hospital email." : e instanceof Error ? e.message : "Sending failed.";
      await sb.from("tpa_reminder_runs").update({ status: "failed", error: error.slice(0, 500) }).eq("id", slot.id);
      return { ok: false as const, error };
    }
  }
  if (actor) {
    const note = `\n\n[${opts.mode === "send" ? `Sent from ${mailbox?.email_address}${opts.trigger === "scheduled" ? " automatically" : ""}` : "Sent outside RCM Buddy and recorded"} · attachment ${fileName} · ${batch.count} claims · SHA-256 ${fingerprint}]`;
    const { error } = await sb.from("outbound_messages").insert({
      hospital_id: hospitalId, organization_id: hospitalId, claim_id: null, template_id: prep.template.id, template_name: prep.template.name.slice(0, 120), channel: "email",
      recipient: recipient.slice(0, 320), subject: msg.subject.slice(0, 300), body: (msg.body.slice(0, 8000 - note.length) + note), body_sha256: "", created_by: actor,
    });
    if (error) console.error("Reminder was sent but the outbound log entry failed", error);
  }
  return { ok: true as const, recipient };
}

export async function sendReminderNow(context: Context, input: { hospitalId: string; payerKey: string; mode: "send" | "record" }) {
  const { isAdmin } = await assertAccess(context, input.hospitalId);
  if (input.mode === "send" && !isAdmin) return { ok: false as const, error: "Only this hospital's administrators can send from the hospital mailbox." };
  const prep = await prepare(context.supabase, input.hospitalId, context.userId, Date.now());
  const batch = prep.batches.find((b) => b.payerKey === input.payerKey);
  if (!batch) return { ok: false as const, error: "This payer has no pending claims to remind about any more." };
  return deliver(input.hospitalId, prep, batch, { mode: input.mode, trigger: "manual", actor: context.userId, secret: process.env["APP_USER_CONNECTION_KEY_SECRET"] });
}

/** Daily job: hospitals with automatic sending on, on their chosen India weekdays, one email per payer that has a contact. */
export async function runScheduledReminders(secret: string) {
  const sb = await admin();
  const now = Date.now();
  const { data } = await sb.from("tpa_reminder_settings").select("hospital_id, send_days").eq("auto_send", true).order("hospital_id").limit(500);
  let sent = 0, failed = 0, hospitals = 0;
  for (const row of data ?? []) {
    if (!dueToday(row.send_days, now)) continue;
    try {
      const mailbox = await sendingMailbox(row.hospital_id);
      if (!mailbox) continue;
      hospitals++;
      const prep = await prepare(sb, row.hospital_id, mailbox.user_id, now);
      for (const batch of prep.batches) {
        if (!prep.contacts.get(batch.payerKey)?.emails.length) continue;
        const r = await deliver(row.hospital_id, prep, batch, { mode: "send", trigger: "scheduled", actor: mailbox.user_id, secret });
        if (r.ok) sent++; else if (!r.error.includes("already")) failed++;
      }
    } catch (e) { failed++; console.error("Scheduled reminders failed for a hospital", e); }
  }
  return { hospitals, sent, failed };
}
