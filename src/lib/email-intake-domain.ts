// Client-safe helpers for routing incoming hospital email into the review queue.

/** Candidate claim numbers: whole tokens only, compared exactly in the database. */
export function extractClaimNumberCandidates(...texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) {
    for (const raw of text.match(/[A-Za-z0-9][A-Za-z0-9/_.-]{3,48}[A-Za-z0-9]/g) ?? []) {
      if (!/\d/.test(raw)) continue; // claim numbers always contain a digit
      found.add(raw);
      if (found.size >= 200) return [...found];
    }
  }
  return [...found];
}

export type IncomingMessage = {
  providerMessageId: string; internetMessageId: string | null; threadId: string | null;
  senderEmail: string; senderName: string | null; to: string[]; cc: string[];
  subject: string; bodyText: string; receivedAt: string;
};

function b64urlDecode(data: string) {
  const bin = atob(data.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function splitAddresses(value: string | undefined) {
  return (value ?? "").split(",").map((v) => (v.match(/<([^>]+)>/)?.[1] ?? v).trim()).filter(Boolean);
}

type GmailPart = { mimeType?: string; body?: { data?: string }; parts?: GmailPart[] };
function gmailText(part: GmailPart | undefined): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) return b64urlDecode(part.body.data);
  for (const child of part.parts ?? []) { const t = gmailText(child); if (t) return t; }
  if (part.mimeType === "text/html" && part.body?.data) return b64urlDecode(part.body.data).replace(/<[^>]+>/g, " ");
  return "";
}

export function parseGmailMessage(m: { id: string; threadId?: string; internalDate?: string; payload?: GmailPart & { headers?: { name: string; value: string }[] } }): IncomingMessage {
  const h = (n: string) => m.payload?.headers?.find((x) => x.name.toLowerCase() === n)?.value;
  const from = h("from") ?? "";
  return {
    providerMessageId: m.id, internetMessageId: h("message-id") ?? null, threadId: m.threadId ?? null,
    senderEmail: (from.match(/<([^>]+)>/)?.[1] ?? from).trim() || "unknown",
    senderName: from.includes("<") ? from.split("<")[0]!.replace(/"/g, "").trim() || null : null,
    to: splitAddresses(h("to")), cc: splitAddresses(h("cc")), subject: h("subject") ?? "",
    bodyText: gmailText(m.payload).slice(0, 100_000),
    receivedAt: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
  };
}

type GraphAddress = { emailAddress?: { address?: string; name?: string } };
export function parseOutlookMessage(m: { id: string; internetMessageId?: string; conversationId?: string; subject?: string; from?: GraphAddress; toRecipients?: GraphAddress[]; ccRecipients?: GraphAddress[]; receivedDateTime: string; body?: { content?: string } }): IncomingMessage {
  const list = (a?: GraphAddress[]) => (a ?? []).map((x) => x.emailAddress?.address ?? "").filter(Boolean);
  return {
    providerMessageId: m.id, internetMessageId: m.internetMessageId ?? null, threadId: m.conversationId ?? null,
    senderEmail: m.from?.emailAddress?.address ?? "unknown", senderName: m.from?.emailAddress?.name ?? null,
    to: list(m.toRecipients), cc: list(m.ccRecipients), subject: m.subject ?? "",
    bodyText: (m.body?.content ?? "").slice(0, 100_000), receivedAt: new Date(m.receivedDateTime).toISOString(),
  };
}