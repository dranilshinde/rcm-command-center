import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { appUserReconnectRequired, callAsAppUser } from "@/integrations/lovable/appUserConnector";
import { decryptConnectionKey } from "./connectionKeyCrypto.server";
import { MAILBOX_PROVIDERS, type MailboxProvider } from "./mailbox-domain";
import { extractClaimNumberCandidates, parseGmailMessage, parseOutlookMessage, type IncomingMessage } from "./email-intake-domain";
import { parsePayerEmail } from "./email-parser-domain";

type Context = { supabase: SupabaseClient<Database>; userId: string };
type Folder = { id: string; name: string };
type Attachment = { providerId: string; fileName: string; mimeType: string; bytes: Uint8Array };
type Fetched = IncomingMessage & { attachments: () => Promise<Attachment[]> };

const GATEWAY = "https://connector-gateway.lovable.dev";
const BATCH = 25;
const MAX_ATTACHMENT = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 5;
const XLSX_MIME = /^application\/(vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|vnd\.ms-excel)$/;
const READABLE = /^(application\/pdf|text\/plain|text\/csv|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.ms-excel)$/;
export const DEFAULT_FOLDER: Record<MailboxProvider, Folder> = { google_mail: { id: "INBOX", name: "Inbox" }, microsoft_outlook: { id: "inbox", name: "Inbox" } };

async function fail(response: Response): Promise<never> {
  const text = await response.text();
  console.error(`Mailbox read failed [${response.status}]: ${text}`);
  throw new Error(`The email provider refused the read [${response.status}]. Try Verify access.`);
}
class Reconnect extends Error {}

function caller(provider: MailboxProvider, key: string) {
  return async (path: string, init?: RequestInit) => {
    const r = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: key, connectorId: provider, path, ...(init ? { init } : {}), requiredScopes: MAILBOX_PROVIDERS[provider].scopes });
    if (await appUserReconnectRequired(r)) throw new Reconnect();
    if (!r.ok) return fail(r);
    return r;
  };
}
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

type GmailPart = { filename?: string; mimeType?: string; body?: { attachmentId?: string; size?: number }; parts?: GmailPart[] };
function gmailAttachmentParts(p: GmailPart | undefined, out: GmailPart[] = []) {
  if (!p) return out;
  if (p.filename && p.body?.attachmentId) out.push(p);
  for (const c of p.parts ?? []) gmailAttachmentParts(c, out);
  return out;
}

async function fetchFolder(provider: MailboxProvider, key: string, folder: Folder, since: string | null): Promise<Fetched[]> {
  const call = caller(provider, key);
  if (provider === "google_mail") {
    const q = encodeURIComponent(since ? `after:${Math.floor(Date.parse(since) / 1000)}` : "newer_than:7d");
    const list = await call(`/gmail/v1/users/me/messages?maxResults=${BATCH}&labelIds=${encodeURIComponent(folder.id)}&q=${q}`);
    const ids = ((await list.json()) as { messages?: { id: string }[] }).messages ?? [];
    const out: Fetched[] = [];
    for (const { id } of ids) {
      const raw = await (await call(`/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`)).json();
      const parts = gmailAttachmentParts(raw.payload).filter((p) => READABLE.test(p.mimeType ?? "") && (p.body?.size ?? 0) <= MAX_ATTACHMENT).slice(0, MAX_ATTACHMENTS);
      out.push({ ...parseGmailMessage(raw), attachments: async () => Promise.all(parts.map(async (p) => {
        const a = (await (await call(`/gmail/v1/users/me/messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(p.body!.attachmentId!)}`)).json()) as { data: string };
        return { providerId: p.body!.attachmentId!, fileName: p.filename!, mimeType: p.mimeType!, bytes: b64(a.data) };
      })) });
    }
    return out;
  }
  const filter = since ? `&$filter=${encodeURIComponent(`receivedDateTime gt ${since}`)}` : "";
  const r = await call(`/me/mailFolders/${encodeURIComponent(folder.id)}/messages?$top=${BATCH}&$orderby=receivedDateTime desc&$select=id,internetMessageId,conversationId,subject,from,toRecipients,ccRecipients,receivedDateTime,body,hasAttachments${filter}`,
    { headers: { Prefer: 'outlook.body-content-type="text"' } });
  const rows = ((await r.json()) as { value?: (Parameters<typeof parseOutlookMessage>[0] & { hasAttachments?: boolean })[] }).value ?? [];
  return rows.map((m) => ({ ...parseOutlookMessage(m), attachments: async () => {
    if (!m.hasAttachments) return [];
    const list = ((await (await call(`/me/messages/${encodeURIComponent(m.id)}/attachments`)).json()) as { value?: { id: string; name: string; contentType: string; size: number; contentBytes?: string }[] }).value ?? [];
    return list.filter((a) => a.contentBytes && READABLE.test(a.contentType) && a.size <= MAX_ATTACHMENT).slice(0, MAX_ATTACHMENTS)
      .map((a) => ({ providerId: a.id, fileName: a.name, mimeType: a.contentType, bytes: b64(a.contentBytes!) }));
  } }));
}

async function extractText(a: Attachment): Promise<{ text: string | null; status: "extracted" | "no_text" | "failed" }> {
  try {
    if (XLSX_MIME.test(a.mimeType)) {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(a.bytes, { type: "array" });
      const text = wb.SheetNames.slice(0, 3).map((n) => { const ws = wb.Sheets[n]; return ws ? XLSX.utils.sheet_to_csv(ws) : ""; }).join("\n").slice(0, 50_000);
      return text.trim() ? { text, status: "extracted" } : { text: null, status: "no_text" };
    }
    if (a.mimeType !== "application/pdf") return { text: new TextDecoder().decode(a.bytes).slice(0, 50_000), status: "extracted" };
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const { text } = await pdfText(await getDocumentProxy(new Uint8Array(a.bytes)), { mergePages: true });
    const clean = (Array.isArray(text) ? text.join("\n") : text).trim().slice(0, 50_000);
    return clean ? { text: clean, status: "extracted" } : { text: null, status: "no_text" }; // scanned PDFs have no text layer
  } catch (e) { console.error("Attachment text extraction failed", e); return { text: null, status: "failed" }; }
}

/** Lists the mailbox's folders/labels so the hospital admin can choose which to read. */
export async function listFolders(context: Context, input: { hospitalId: string; provider: MailboxProvider }, secret: string): Promise<Folder[]> {
  const { conn } = await loadConnection(context, input);
  const call = caller(input.provider, await decryptConnectionKey(conn.connection_key_ciphertext, secret));
  try {
    if (input.provider === "google_mail") {
      const labels = ((await (await call("/gmail/v1/users/me/labels")).json()) as { labels?: { id: string; name: string; type: string }[] }).labels ?? [];
      return labels.filter((l) => l.type === "user" || ["INBOX", "IMPORTANT", "STARRED"].includes(l.id)).map((l) => ({ id: l.id, name: l.id === "INBOX" ? "Inbox" : l.name })).sort((a, b) => a.name.localeCompare(b.name));
    }
    const out: Folder[] = [];
    const top = ((await (await call("/me/mailFolders?$top=100&$select=id,displayName,childFolderCount")).json()) as { value?: { id: string; displayName: string; childFolderCount: number }[] }).value ?? [];
    for (const f of top) {
      out.push({ id: f.id, name: f.displayName });
      if (f.childFolderCount > 0 && out.length < 150) {
        const kids = ((await (await call(`/me/mailFolders/${encodeURIComponent(f.id)}/childFolders?$top=50&$select=id,displayName`)).json()) as { value?: { id: string; displayName: string }[] }).value ?? [];
        for (const k of kids) out.push({ id: k.id, name: `${f.displayName} / ${k.displayName}` });
      }
    }
    return out;
  } catch (e) {
    if (e instanceof Reconnect) throw new Error("Mailbox access needs to be renewed. Reconnect it first.");
    throw e;
  }
}

async function assertAdmin(context: Context, hospitalId: string) {
  const { data: admin } = await context.supabase.rpc("is_hospital_admin", { _user_id: context.userId, _hospital_id: hospitalId });
  if (admin !== true) throw new Error("Only this hospital's administrator can manage its mailbox.");
}
async function loadConnection(context: Context | null, input: { hospitalId: string; provider: MailboxProvider }) {
  if (context) await assertAdmin(context, input.hospitalId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: conn } = await supabaseAdmin.from("app_user_connections").select("id, status, connection_key_ciphertext, hospitals!inner(organization_id)")
    .eq("hospital_id", input.hospitalId).eq("connector_id", input.provider).maybeSingle();
  if (!conn) throw new Error("Connect this mailbox first.");
  if (conn.status !== "connected") throw new Error("Mailbox access needs to be renewed. Reconnect it first.");
  return { conn, supabaseAdmin, organizationId: (conn.hospitals as unknown as { organization_id: string }).organization_id };
}

export async function saveSyncSettings(context: Context, input: { hospitalId: string; provider: MailboxProvider; autoSync: boolean; folders: Folder[] }) {
  const { supabaseAdmin, organizationId } = await loadConnection(context, input);
  const { error } = await supabaseAdmin.from("mailbox_sync_settings").upsert({
    organization_id: organizationId, hospital_id: input.hospitalId, provider: input.provider,
    auto_sync: input.autoSync, folders: input.folders, updated_by: context.userId,
  }, { onConflict: "hospital_id,provider" });
  if (error) { console.error(error); throw new Error("We could not save the email checking settings."); }
  return { ok: true };
}

/** Reads chosen folders of one hospital mailbox, parses claim emails and attachments, and queues proposals for staff review. Never changes claims. */
export async function runMailboxSync(context: Context | null, input: { hospitalId: string; provider: MailboxProvider }, secret: string) {
  const { conn, supabaseAdmin, organizationId } = await loadConnection(context, input);
  const { data: settings } = await supabaseAdmin.from("mailbox_sync_settings").select("folders, folder_watermarks").eq("hospital_id", input.hospitalId).eq("provider", input.provider).maybeSingle();
  const folders = ((settings?.folders as Folder[] | undefined)?.length ? settings!.folders : [DEFAULT_FOLDER[input.provider]]) as Folder[];
  const marks = { ...((settings?.folder_watermarks ?? {}) as Record<string, string>) };
  const key = await decryptConnectionKey(conn.connection_key_ciphertext, secret);
  let checked = 0, stored = 0, matched = 0, proposals = 0, attachments = 0, more = false;
  const record = (status: "ok" | "failed", summary: string) => supabaseAdmin.from("mailbox_sync_settings").upsert({
    organization_id: organizationId, hospital_id: input.hospitalId, provider: input.provider, folder_watermarks: marks,
    last_run_at: new Date().toISOString(), last_run_status: status, last_run_summary: summary.slice(0, 500),
  }, { onConflict: "hospital_id,provider" });
  try {
    for (const folder of folders) {
      const messages = await fetchFolder(input.provider, key, folder, marks[folder.id] ?? null);
      checked += messages.length; if (messages.length === BATCH) more = true;
      for (const m of messages) {
        const { data: email, error } = await supabaseAdmin.from("inbound_emails").insert({
          organization_id: organizationId, hospital_id: input.hospitalId, mailbox_connection_id: conn.id, provider: input.provider,
          provider_message_id: m.providerMessageId, internet_message_id: m.internetMessageId, thread_id: m.threadId,
          sender_email: m.senderEmail, sender_name: m.senderName, to_addresses: m.to, cc_addresses: m.cc,
          subject: m.subject, body_text: m.bodyText, received_at: m.receivedAt, folder_id: folder.id, folder_name: folder.name,
        }).select("id").maybeSingle();
        if (error?.code === "23505") continue; // already stored (seen in another folder or earlier run)
        if (error || !email) throw new Error("Some emails could not be saved. Saved emails are kept; the next run continues.");
        stored++;
        let attachmentText = "";
        for (const a of await m.attachments()) {
          const id = crypto.randomUUID();
          const path = `${input.hospitalId}/${email.id}/${id}`;
          const up = await supabaseAdmin.storage.from("inbound-email-attachments").upload(path, a.bytes, { contentType: a.mimeType, upsert: false });
          if (up.error) { console.error("Attachment upload failed", up.error); continue; }
          const ex = await extractText(a);
          await supabaseAdmin.from("inbound_email_attachments").insert({ id, organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id,
            provider_attachment_id: a.providerId.slice(0, 500), file_name: a.fileName.slice(0, 255), mime_type: a.mimeType, size_bytes: a.bytes.byteLength, storage_path: path,
            extracted_text: ex.text, extraction_status: ex.status });
          attachments++;
          if (ex.text) attachmentText += `\n${ex.text}`;
        }
        const numbers = extractClaimNumberCandidates(m.subject, m.bodyText, attachmentText);
        const { data: hits } = numbers.length
          ? await supabaseAdmin.rpc("email_exact_claim_candidates", { _hospital: input.hospitalId, _numbers: numbers })
          : { data: [] as { claim_id: string; identifier_type: string; identifier_value: string }[] };
        const byClaim = new Map<string, { id: string; value: string }>();
        for (const hit of hits ?? []) {
          const { data: match } = await supabaseAdmin.from("email_claim_matches").insert({
            organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id, claim_id: hit.claim_id,
            identifier_type: hit.identifier_type, identifier_value: hit.identifier_value,
          }).select("id").maybeSingle();
          if (match && !byClaim.has(hit.claim_id)) byClaim.set(hit.claim_id, { id: match.id, value: hit.identifier_value });
        }
        let parsed = parsePayerEmail({ subject: m.subject, body: m.bodyText, attachmentText, receivedAt: m.receivedAt, matchedClaims: byClaim.size, senderEmail: m.senderEmail });
        let parserVersion = "rules-v2";
        if (parsed.eventType === "other" || byClaim.size === 0) {
          const full = [m.subject, m.bodyText, attachmentText].join("\n");
          const { aiExtract, verifiedRefs, aiProposal } = await import("./email-ai-fallback.server");
          const ai = await aiExtract(full);
          if (ai && ai.event_type !== "other") {
            const refs = verifiedRefs(ai, full).filter((r) => !numbers.includes(r));
            const { data: aiHits } = refs.length ? await supabaseAdmin.rpc("email_exact_claim_candidates", { _hospital: input.hospitalId, _numbers: refs }) : { data: [] as { claim_id: string; identifier_type: string; identifier_value: string }[] };
            for (const hit of aiHits ?? []) {
              if (byClaim.has(hit.claim_id)) continue;
              const { data: match } = await supabaseAdmin.from("email_claim_matches").insert({ organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id, claim_id: hit.claim_id, identifier_type: hit.identifier_type, identifier_value: hit.identifier_value }).select("id").maybeSingle();
              if (match) byClaim.set(hit.claim_id, { id: match.id, value: hit.identifier_value });
            }
            const p = aiProposal(ai, byClaim.size, m.receivedAt);
            parsed = { eventType: ai.event_type, changes: p.changes, confidence: byClaim.size === 1 ? "medium" : "low", facts: [...parsed.facts, ...p.facts] };
            parserVersion = "ai-v1";
          }
        }
        const evidence = (claimNo: string | null) => [claimNo ? `Exact claim number ${claimNo} found` : "No exact claim number found", ...parsed.facts].join(" · ").slice(0, 2000);
        for (const [claimId, match] of byClaim) {
          await supabaseAdmin.from("email_parsed_events").insert({
            organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id, event_key: `claim:${claimId}`,
            event_type: parsed.eventType, proposed_changes: parsed.changes, confidence: parsed.confidence, parser_version: parserVersion,
            evidence_text: evidence(match.value), match_id: match.id, claim_id: claimId,
          });
          proposals++;
        }
        if (byClaim.size) matched++;
        else await supabaseAdmin.from("email_parsed_events").insert({ organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id, event_type: parsed.eventType, parser_version: parserVersion, evidence_text: evidence(null) });
        await supabaseAdmin.from("inbound_emails").update({ processing_status: "parsed", parsed_at: new Date().toISOString() }).eq("id", email.id);
        if (!marks[folder.id] || m.receivedAt > marks[folder.id]!) marks[folder.id] = m.receivedAt;
      }
    }
  } catch (e) {
    if (e instanceof Reconnect) {
      await supabaseAdmin.from("app_user_connections").update({ status: "reconnect_required", ...(context ? { updated_by: context.userId } : {}) }).eq("id", conn.id);
      await record("failed", "Mailbox access needs to be renewed.");
      throw new Error("Mailbox access needs to be renewed. Reconnect it first.");
    }
    await record("failed", e instanceof Error ? e.message : "Email check failed.");
    throw e;
  }
  const summary = `Checked ${checked} emails in ${folders.length} folder(s) · ${stored} new · ${matched} matched · ${proposals} proposals · ${attachments} attachments read`;
  await record("ok", summary);
  return { checked, stored, matched, proposals, attachments, more, summary };
}

/** Hourly job: runs every hospital mailbox whose admin turned on automatic checking. */
export async function runScheduledMailboxSync(secret: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("mailbox_sync_settings").select("hospital_id, provider").eq("auto_sync", true).limit(200);
  const results: { hospitalId: string; provider: string; ok: boolean; summary: string }[] = [];
  for (const row of data ?? []) {
    try {
      const r = await runMailboxSync(null, { hospitalId: row.hospital_id, provider: row.provider as MailboxProvider }, secret);
      results.push({ hospitalId: row.hospital_id, provider: row.provider, ok: true, summary: r.summary });
    } catch (e) { results.push({ hospitalId: row.hospital_id, provider: row.provider, ok: false, summary: e instanceof Error ? e.message : "failed" }); }
  }
  return results;
}
