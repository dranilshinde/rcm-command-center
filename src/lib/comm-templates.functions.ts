import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CHANNELS, TEMPLATE_CATEGORIES, claimMergeValues, unknownTokens } from "./comm-templates";

const keys = <T extends object>(o: T) => Object.keys(o) as [string, ...string[]];
const PAGE = 25;

export const listCommTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ context, data }) => {
    let q = context.supabase.from("communication_templates").select("id, hospital_id, name, category, subject, body, is_active, updated_at").order("name").order("id").limit(500);
    q = data.hospitalId ? q.or(`hospital_id.is.null,hospital_id.eq.${data.hospitalId}`) : q.is("hospital_id", null);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load templates.");
    return rows ?? [];
  });

export const saveCommTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid().nullable(), hospitalId: z.string().uuid().nullable(), name: z.string().trim().min(2).max(120),
    category: z.enum(keys(TEMPLATE_CATEGORIES)), subject: z.string().trim().max(200), body: z.string().trim().min(1).max(6000), active: z.boolean(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const bad = unknownTokens(`${data.subject}\n${data.body}`);
    if (bad.length) return { ok: false as const, error: `Unknown placeholder: ${bad.map((b) => `{{${b}}}`).join(", ")}` };
    const row = { name: data.name, category: data.category, subject: data.subject, body: data.body, is_active: data.active, updated_by: context.userId };
    const denied = data.hospitalId ? "Only this hospital's admins can change its templates." : "Only platform Super Admins can change platform templates.";
    if (data.id) {
      // hospital_id is part of the filter so a template can never be moved to another scope.
      let q = context.supabase.from("communication_templates").update(row).eq("id", data.id);
      q = data.hospitalId ? q.eq("hospital_id", data.hospitalId) : q.is("hospital_id", null);
      const { data: done, error } = await q.select("id");
      if (error || !done?.length) return { ok: false as const, error: denied };
    } else {
      const { error } = await context.supabase.from("communication_templates").insert({ ...row, hospital_id: data.hospitalId });
      if (error) return { ok: false as const, error: denied };
    }
    return { ok: true as const };
  });

/** Looks a claim up by any of its numbers within one hospital and returns the placeholder values for it. */
export const getClaimMergeValues = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid(), claimNo: z.string().trim().min(2).max(80).regex(/^[\w\-/. ]+$/) }).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const [{ data: claims }, { data: hospital }, { data: profile }] = await Promise.all([
      sb.from("claims").select("id, claim_code, external_claim_no, claimed_amount, approved_amount, settled_amount, tds_amount, adjusted_amount, document_submitted_at, patient_id, admission_id")
        .eq("hospital_id", data.hospitalId).is("deleted_at", null)
        .or(`claim_code.eq."${data.claimNo}",external_claim_no.eq."${data.claimNo}",initial_claim_no.eq."${data.claimNo}"`).limit(2),
      sb.from("hospitals").select("name").eq("id", data.hospitalId).maybeSingle(),
      sb.from("profiles").select("full_name").eq("id", context.userId).maybeSingle(),
    ]);
    const sender = profile?.full_name ?? null;
    const base = { hospital: hospital?.name ?? null, sender };
    const c = claims?.[0];
    if (!c || (claims?.length ?? 0) > 1) {
      return { found: false as const, error: c ? "More than one claim has this number. Use our own claim number." : "No claim with this number in this hospital.", values: claimMergeValues({ claim_code: "" }, base), claimId: null, recipient: "" };
    }
    const [{ data: patient }, { data: adm }] = await Promise.all([
      sb.from("patients").select("full_name").eq("id", c.patient_id).maybeSingle(),
      sb.from("admissions").select("insurer_id, tpa_id").eq("id", c.admission_id).maybeSingle(),
    ]);
    const [{ data: tpa }, { data: insurer }] = await Promise.all([
      adm?.tpa_id ? sb.from("tpas").select("name, support_email").eq("id", adm.tpa_id).maybeSingle() : Promise.resolve({ data: null }),
      adm?.insurer_id ? sb.from("insurers").select("name, support_email").eq("id", adm.insurer_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    return {
      found: true as const, error: null, claimId: c.id, recipient: tpa?.support_email ?? insurer?.support_email ?? "",
      values: claimMergeValues(c, { ...base, tpa: tpa?.name ?? null, insurer: insurer?.name ?? null, patient: patient?.full_name ?? null }),
    };
  });

export const logOutboundMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    hospitalId: z.string().uuid(), claimId: z.string().uuid().nullable(), templateId: z.string().uuid().nullable(), templateName: z.string().max(120).nullable(),
    channel: z.enum(keys(CHANNELS)), recipient: z.string().trim().min(2).max(320), subject: z.string().trim().max(300), body: z.string().trim().min(1).max(8000),
  }).parse(d))
  .handler(async ({ context, data }) => {
    if (/\{\{\s*[a-zA-Z_]+\s*\}\}/.test(`${data.subject}\n${data.body}`)) return { ok: false as const, error: "The message still has unfilled placeholders. Fill or remove them first." };
    // organization, recorder, time and fingerprint are set by the database trigger; the values here are placeholders it overwrites.
    const { error } = await context.supabase.from("outbound_messages").insert({
      hospital_id: data.hospitalId, claim_id: data.claimId, template_id: data.templateId, template_name: data.templateName, channel: data.channel,
      recipient: data.recipient, subject: data.subject, body: data.body, created_by: context.userId, organization_id: data.hospitalId, body_sha256: "",
    });
    if (error) return { ok: false as const, error: "Could not record the message. Check that you have access to this hospital." };
    return { ok: true as const };
  });

export const listOutboundMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid(), page: z.number().int().min(1).max(10000), search: z.string().trim().max(80) }).parse(d))
  .handler(async ({ context, data }) => {
    let q = context.supabase.from("outbound_messages")
      .select("id, claim_id, claim_code, template_name, channel, recipient, subject, body, body_sha256, created_by, created_at", { count: "exact" })
      .eq("hospital_id", data.hospitalId).order("created_at", { ascending: false }).order("id").range((data.page - 1) * PAGE, data.page * PAGE - 1);
    const s = data.search.replace(/[%_,()"\\]/g, "");
    if (s) q = q.or(`claim_code.ilike.%${s}%,recipient.ilike.%${s}%,subject.ilike.%${s}%`);
    const { data: rows, count, error } = await q;
    if (error) throw new Error("Could not load the outbound log.");
    const ids = [...new Set((rows ?? []).map((r) => r.created_by))];
    const { data: people } = ids.length ? await context.supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
    const name = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    return { rows: (rows ?? []).map((r) => ({ ...r, by: name.get(r.created_by) ?? "Staff" })), total: count ?? 0, pageSize: PAGE };
  });
