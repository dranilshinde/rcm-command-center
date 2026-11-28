import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { appUserReconnectRequired, callAsAppUser } from "@/integrations/lovable/appUserConnector";
import { decryptConnectionKey } from "./connectionKeyCrypto.server";
import { MAILBOX_PROVIDERS, type MailboxProvider } from "./mailbox-domain";
import { extractClaimNumberCandidates, parseGmailMessage, parseOutlookMessage, type IncomingMessage } from "./email-intake-domain";

type Context = { supabase: SupabaseClient<Database>; userId: string };
const GATEWAY = "https://connector-gateway.lovable.dev";
const BATCH = 25;

async function fail(response: Response): Promise<never> {
  const text = await response.text();
  console.error(`Mailbox read failed [${response.status}]: ${text}`);
  throw new Error(`The email provider refused the read [${response.status}]. Try Verify access.`);
}

async function fetchNewMessages(provider: MailboxProvider, key: string, since: string | null): Promise<IncomingMessage[] | "reconnect"> {
  const call = (path: string, init?: RequestInit) => callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: key, connectorId: provider, path, ...(init ? { init } : {}), requiredScopes: MAILBOX_PROVIDERS[provider].scopes });
  if (provider === "google_mail") {
    const q = encodeURIComponent(`in:inbox${since ? ` after:${Math.floor(Date.parse(since) / 1000)}` : " newer_than:7d"}`);
    const list = await call(`/gmail/v1/users/me/messages?maxResults=${BATCH}&q=${q}`);
    if (await appUserReconnectRequired(list)) return "reconnect";
    if (!list.ok) return fail(list);
    const ids = ((await list.json()) as { messages?: { id: string }[] }).messages ?? [];
    const out: IncomingMessage[] = [];
    for (const { id } of ids) {
      const r = await call(`/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`);
      if (!r.ok) return fail(r);
      out.push(parseGmailMessage(await r.json()));
    }
    return out;
  }
  const filter = since ? `&$filter=${encodeURIComponent(`receivedDateTime gt ${since}`)}` : "";
  const r = await call(`/me/mailFolders/inbox/messages?$top=${BATCH}&$orderby=receivedDateTime desc&$select=id,internetMessageId,conversationId,subject,from,toRecipients,ccRecipients,receivedDateTime,body${filter}`,
    { headers: { Prefer: 'outlook.body-content-type="text"' } });
  if (await appUserReconnectRequired(r)) return "reconnect";
  if (!r.ok) return fail(r);
  return (((await r.json()) as { value?: Parameters<typeof parseOutlookMessage>[0][] }).value ?? []).map(parseOutlookMessage);
}

/** Reads new inbox mail for one hospital mailbox and routes it to the review queue. Never changes claims. */
export async function syncHospitalMailbox(context: Context, input: { hospitalId: string; provider: MailboxProvider }, encryptionSecret: string) {
  const { data: admin } = await context.supabase.rpc("is_hospital_admin", { _user_id: context.userId, _hospital_id: input.hospitalId });
  if (admin !== true) throw new Error("Only this hospital's administrator can check its mailbox.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: conn } = await supabaseAdmin.from("app_user_connections").select("id, status, connection_key_ciphertext, hospitals!inner(organization_id)")
    .eq("hospital_id", input.hospitalId).eq("connector_id", input.provider).maybeSingle();
  if (!conn) throw new Error("Connect this mailbox first.");
  if (conn.status !== "connected") throw new Error("Mailbox access needs to be renewed. Reconnect it first.");
  const organizationId = (conn.hospitals as unknown as { organization_id: string }).organization_id;
  const { data: last } = await supabaseAdmin.from("inbound_emails").select("received_at").eq("mailbox_connection_id", conn.id).order("received_at", { ascending: false }).limit(1).maybeSingle();
  const messages = await fetchNewMessages(input.provider, await decryptConnectionKey(conn.connection_key_ciphertext, encryptionSecret), last?.received_at ?? null);
  if (messages === "reconnect") {
    await supabaseAdmin.from("app_user_connections").update({ status: "reconnect_required", updated_by: context.userId }).eq("id", conn.id);
    throw new Error("Mailbox access needs to be renewed. Reconnect it first.");
  }
  let stored = 0, matched = 0;
  for (const m of messages) {
    const { data: email, error } = await supabaseAdmin.from("inbound_emails").insert({
      organization_id: organizationId, hospital_id: input.hospitalId, mailbox_connection_id: conn.id, provider: input.provider,
      provider_message_id: m.providerMessageId, internet_message_id: m.internetMessageId, thread_id: m.threadId,
      sender_email: m.senderEmail, sender_name: m.senderName, to_addresses: m.to, cc_addresses: m.cc,
      subject: m.subject, body_text: m.bodyText, received_at: m.receivedAt,
    }).select("id").maybeSingle();
    if (error?.code === "23505") continue; // already stored
    if (error || !email) throw new Error("Some emails could not be saved. Try again; saved emails are kept.");
    stored++;
    const numbers = extractClaimNumberCandidates(m.subject, m.bodyText);
    const { data: hits } = numbers.length
      ? await supabaseAdmin.rpc("email_exact_claim_candidates", { _hospital: input.hospitalId, _numbers: numbers })
      : { data: [] as { claim_id: string; identifier_type: string; identifier_value: string }[] };
    const seen = new Set<string>();
    for (const hit of hits ?? []) {
      const { data: match } = await supabaseAdmin.from("email_claim_matches").insert({
        organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id, claim_id: hit.claim_id,
        identifier_type: hit.identifier_type, identifier_value: hit.identifier_value,
      }).select("id").maybeSingle();
      if (!match || seen.has(hit.claim_id)) continue;
      seen.add(hit.claim_id);
      await supabaseAdmin.from("email_parsed_events").insert({
        organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id, event_key: `claim:${hit.claim_id}`,
        evidence_text: `Exact claim number ${hit.identifier_value} found`, match_id: match.id, claim_id: hit.claim_id,
      });
    }
    if (seen.size) matched++;
    else await supabaseAdmin.from("email_parsed_events").insert({ organization_id: organizationId, hospital_id: input.hospitalId, email_id: email.id, evidence_text: "No exact claim number found" });
    await supabaseAdmin.from("inbound_emails").update({ processing_status: "parsed", parsed_at: new Date().toISOString() }).eq("id", email.id);
  }
  return { checked: messages.length, stored, matched, more: messages.length === BATCH };
}