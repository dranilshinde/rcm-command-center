import { annexureFromSheet } from "./remittance-domain";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { mailboxInput } from "./mailbox-domain";

function secrets() {
  const secret = process.env["APP_USER_CONNECTION_KEY_SECRET"];
  if (!secret || !process.env["LOVABLE_API_KEY"]) throw new Error("Email reading is not activated yet.");
  return secret;
}
export type AppliedChanges = { status?: { from: string; to: string }; approved_amount?: { from: number; to: number }; query?: { text: string; due_at: string | null } };
const folder = z.object({ id: z.string().min(1).max(500), name: z.string().min(1).max(200) });

export const checkMailboxNow = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => mailboxInput.parse(i))
  .handler(async ({ context, data }) => {
    const { runMailboxSync } = await import("./email-intake.server");
    return runMailboxSync(context, data, secrets());
  });

export const getMailboxSync = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ hospitalId: z.string().uuid() }).parse(i))
  .handler(async ({ context, data }) => {
    // RLS: only this hospital's administrator can read the settings.
    const { data: rows } = await context.supabase.from("mailbox_sync_settings")
      .select("provider, auto_sync, folders, last_run_at, last_run_status, last_run_summary").eq("hospital_id", data.hospitalId);
    return (rows ?? []).map((r) => ({ ...r, folders: r.folders as { id: string; name: string }[] }));
  });

export const listMailboxFolders = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => mailboxInput.parse(i))
  .handler(async ({ context, data }) => {
    const { listFolders } = await import("./email-intake.server");
    return listFolders(context, data, secrets());
  });

export const saveMailboxSync = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => mailboxInput.extend({ autoSync: z.boolean(), folders: z.array(folder).max(10) }).parse(i))
  .handler(async ({ context, data }) => {
    const { saveSyncSettings } = await import("./email-intake.server");
    return saveSyncSettings(context, data);
  });

export const listEmailReview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ status: z.enum(["pending", "confirmed", "rejected"]) }).parse(i))
  .handler(async ({ context, data }) => {
    // RLS limits rows to hospitals where the user may view claims.
    const { data: rows, error } = await context.supabase.from("email_parsed_events")
      .select("id, review_status, event_type, confidence, parser_version, proposed_changes, applied_changes, applied_at, evidence_text, review_note, reviewed_at, created_at, claim_id, email_id, hospitals(name), inbound_emails(sender_email, sender_name, subject, body_text, received_at, folder_name)")
      .eq("review_status", data.status).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("We could not load the email review queue.");
    const ids = [...new Set((rows ?? []).map((r) => r.claim_id).filter((x): x is string => !!x))];
    const emailIds = [...new Set((rows ?? []).map((r) => r.email_id))];
    const [{ data: claims }, { data: files }] = await Promise.all([
      ids.length ? context.supabase.from("claims").select("id, claim_code, status, approved_amount, claimed_amount").in("id", ids) : Promise.resolve({ data: [] as { id: string; claim_code: string; status: string; approved_amount: number; claimed_amount: number }[] }),
      emailIds.length ? context.supabase.from("inbound_email_attachments").select("id, email_id, file_name, storage_path, extraction_status, extracted_text").in("email_id", emailIds) : Promise.resolve({ data: [] as { id: string; email_id: string; file_name: string; storage_path: string; extraction_status: string; extracted_text: string | null }[] }),
    ]);
    const claim = new Map((claims ?? []).map((c) => [c.id, c]));
    return (rows ?? []).map((r) => ({
      ...r,
      proposed_changes: r.proposed_changes as { status?: string; approved_amount?: number; query_text?: string; query_due_at?: string },
      applied_changes: r.applied_changes as AppliedChanges | null,
      claim: r.claim_id ? claim.get(r.claim_id) ?? null : null,
      attachments: (files ?? []).filter((f) => f.email_id === r.email_id).map(({ extracted_text, ...f }) => ({ ...f, annexure: extracted_text ? annexureFromSheet(extracted_text) : null })),
      inbound_emails: r.inbound_emails ? { ...r.inbound_emails, body_text: r.inbound_emails.body_text.slice(0, 1500) } : null,
    }));
  });

export const attachmentLink = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/) }).parse(i))
  .handler(async ({ context, data }) => {
    // Storage policy allows only staff who can view this hospital's claims.
    const { data: link, error } = await context.supabase.storage.from("inbound-email-attachments").createSignedUrl(data.path, 120);
    if (error || !link) throw new Error("You cannot open this attachment.");
    return { url: link.signedUrl };
  });

export const reviewEmailEvent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid(), decision: z.enum(["confirmed", "rejected"]), note: z.string().max(1000).optional() }).parse(i))
  .handler(async ({ context, data }) => {
    const { data: row, error } = await context.supabase.from("email_parsed_events")
      .update({ review_status: data.decision, review_note: data.note ?? null }).eq("id", data.id).eq("review_status", "pending").select("id").maybeSingle();
    if (error) throw new Error(error.message.includes("exact") ? "Only emails matched to a claim can be confirmed. Reject this one instead." : "You cannot review this email.");
    if (!row) throw new Error("This email was already reviewed or you do not have edit access to claims.");
    return { ok: true };
  });

const changes = z.object({
  status: z.enum(["under_processing", "query", "approved", "partially_rejected", "denied"]).optional(),
  approved_amount: z.number().min(0).max(1e10).optional(),
  query_text: z.string().trim().max(4000).optional(),
  query_due_at: z.string().datetime().optional(),
}).strict();

export const applyEmailEvent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid(), changes, note: z.string().max(1000).optional() }).parse(i))
  .handler(async ({ context, data }) => {
    const { data: applied, error } = await context.supabase.rpc("apply_email_event", { _event: data.id, _changes: data.changes, _note: data.note ?? "" });
    if (error) throw new Error(error.message || "We could not apply this email to the claim.");
    return { applied: applied as AppliedChanges };
  });
