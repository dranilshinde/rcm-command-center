import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { mailboxInput } from "./mailbox-domain";

export const checkMailboxNow = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => mailboxInput.parse(i))
  .handler(async ({ context, data }) => {
    const secret = process.env["APP_USER_CONNECTION_KEY_SECRET"];
    if (!secret || !process.env["LOVABLE_API_KEY"]) throw new Error("Email reading is not activated yet.");
    const { syncHospitalMailbox } = await import("./email-intake.server");
    return syncHospitalMailbox(context, data, secret);
  });

export const listEmailReview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ status: z.enum(["pending", "confirmed", "rejected"]) }).parse(i))
  .handler(async ({ context, data }) => {
    // RLS limits rows to hospitals where the user may view claims.
    const { data: rows, error } = await context.supabase.from("email_parsed_events")
      .select("id, review_status, evidence_text, review_note, reviewed_at, created_at, claim_id, hospitals(name), inbound_emails(sender_email, sender_name, subject, body_text, received_at)")
      .eq("review_status", data.status).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("We could not load the email review queue.");
    const ids = [...new Set((rows ?? []).map((r) => r.claim_id).filter((x): x is string => !!x))];
    const { data: claims } = ids.length ? await context.supabase.from("claims").select("id, claim_code").in("id", ids) : { data: [] as { id: string; claim_code: string }[] };
    const code = new Map((claims ?? []).map((c) => [c.id, c.claim_code]));
    return (rows ?? []).map((r) => ({ ...r, claim_code: r.claim_id ? code.get(r.claim_id) ?? null : null, inbound_emails: r.inbound_emails ? { ...r.inbound_emails, body_text: r.inbound_emails.body_text.slice(0, 1500) } : null }));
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