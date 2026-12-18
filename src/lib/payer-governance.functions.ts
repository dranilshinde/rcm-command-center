import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CONCLUDED_STATUSES, SCORE_WINDOW_DAYS, contractWatch, istToday, scorePayer, type ScoreClaim } from "./payer-governance";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "Enter a valid date");
const optDate = z.union([date, z.literal("")]);
const CONTRACT_COLS = "id, hospital_id, insurer_id, tpa_id, reference_no, start_date, expiry_date, tariff_review_date, notice_days, cashless_tier, settlement_days, status, notes";
const DENIED = "You do not have permission to change payer contracts or meetings for this hospital.";

/** Every payer of one hospital with its contract countdown and its grade on claims concluded in the last 12 months. */
export const getPayerGovernance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const today = istToday();
    const since = istToday(Date.now() - SCORE_WINDOW_DAYS * 864e5);
    const [contracts, insurers, tpas, edit] = await Promise.all([
      sb.from("payer_contracts").select(CONTRACT_COLS).eq("hospital_id", data.hospitalId).limit(2000),
      sb.from("insurers").select("id, name").is("deleted_at", null).order("name").limit(1000),
      sb.from("tpas").select("id, name").is("deleted_at", null).order("name").limit(1000),
      sb.rpc("has_permission", { _user_id: context.userId, _module: "payers", _action: "EDIT" }),
    ]);
    if (contracts.error || insurers.error || tpas.error) throw new Error("Could not read payer contracts. Please try again.");
    const byPayer = new Map<string, ScoreClaim[]>();
    // Every page is read so a grade is never based on a capped sample.
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await sb.from("claims")
        .select("status, claimed_amount, approved_amount, settled_amount, tds_amount, document_submitted_at, payment_date, admissions(insurer_id, tpa_id)")
        .eq("hospital_id", data.hospitalId).is("deleted_at", null).in("status", CONCLUDED_STATUSES).gte("claim_date", since).order("id").range(offset, offset + 499);
      if (error) throw new Error("Could not read every claim, so no payer grades were prepared.");
      for (const { admissions, ...c } of rows ?? []) {
        const key = admissions?.tpa_id ? `tpa:${admissions.tpa_id}` : admissions?.insurer_id ? `insurer:${admissions.insurer_id}` : null;
        if (key) byPayer.set(key, [...(byPayer.get(key) ?? []), c]);
      }
      if ((rows?.length ?? 0) < 500) break;
    }
    const names = new Map<string, string>();
    for (const t of tpas.data ?? []) names.set(`tpa:${t.id}`, t.name);
    for (const i of insurers.data ?? []) names.set(`insurer:${i.id}`, i.name);
    const contractOf = new Map((contracts.data ?? []).map((c) => [c.tpa_id ? `tpa:${c.tpa_id}` : `insurer:${c.insurer_id}`, c]));
    const rows = [...new Set([...contractOf.keys(), ...byPayer.keys()])].filter((k) => names.has(k)).map((key) => {
      const contract = contractOf.get(key) ?? null;
      return { key, kind: key.startsWith("tpa:") ? "tpa" as const : "insurer" as const, payerId: key.split(":")[1] ?? "", name: names.get(key) ?? "—",
        score: scorePayer(byPayer.get(key) ?? []), contract, watch: contract ? contractWatch(contract, today) : null };
    }).sort((a, b) => (a.watch?.alert ? 0 : 1) - (b.watch?.alert ? 0 : 1)
      || (a.score.graded ? a.score.score : 999) - (b.score.graded ? b.score.score : 999) || a.name.localeCompare(b.name));
    return { rows, since, canEdit: edit.data === true, insurers: insurers.data ?? [], tpas: tpas.data ?? [] };
  });

export const savePayerContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid().optional(), hospitalId: z.string().uuid(), kind: z.enum(["tpa", "insurer"]), payerId: z.string().uuid(),
    referenceNo: z.string().trim().max(80), startDate: optDate, expiryDate: date, tariffReviewDate: optDate,
    noticeDays: z.number().int().min(0).max(365), cashlessTier: z.string().trim().max(80), settlementDays: z.number().int().min(1).max(365).nullable(),
    status: z.enum(["active", "under_renewal", "notice_period", "suspended", "ended"]), notes: z.string().trim().max(2000),
  }).refine((v) => !v.startDate || v.startDate <= v.expiryDate, "The start date must be before the expiry date.").parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const values = {
      reference_no: data.referenceNo || null, start_date: data.startDate || null, expiry_date: data.expiryDate, tariff_review_date: data.tariffReviewDate || null,
      notice_days: data.noticeDays, cashless_tier: data.cashlessTier || null, settlement_days: data.settlementDays, status: data.status, notes: data.notes || null, updated_by: context.userId,
    };
    // Row-level security allows the write only with access to this hospital and permission to edit payers.
    const { data: saved, error } = data.id
      ? await sb.from("payer_contracts").update(values).eq("id", data.id).eq("hospital_id", data.hospitalId).select("id")
      : await sb.from("payer_contracts").insert({ hospital_id: data.hospitalId, insurer_id: data.kind === "insurer" ? data.payerId : null, tpa_id: data.kind === "tpa" ? data.payerId : null, ...values }).select("id");
    if (error?.code === "23505") return { ok: false as const, error: "This payer already has a contract for this hospital. Edit that one instead." };
    if (error || !saved?.length) return { ok: false as const, error: DENIED };
    return { ok: true as const };
  });

const payerInput = { hospitalId: z.string().uuid(), kind: z.enum(["tpa", "insurer"]), payerId: z.string().uuid() };

export const listPayerMeetings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object(payerInput).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const [meetings, edit] = await Promise.all([
      sb.from("payer_meetings")
        .select("id, meeting_date, meeting_type, hospital_attendees, payer_attendees, summary, payer_commitments(id, title, due_date, amount, status)")
        .eq("hospital_id", data.hospitalId).eq(data.kind === "tpa" ? "tpa_id" : "insurer_id", data.payerId)
        .order("meeting_date", { ascending: false }).order("id").limit(100),
      sb.rpc("has_permission", { _user_id: context.userId, _module: "payers", _action: "EDIT" }),
    ]);
    if (meetings.error) throw new Error("Could not read the meeting log.");
    return { meetings: meetings.data ?? [], canEdit: edit.data === true, today: istToday() };
  });

export const savePayerMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    ...payerInput, meetingDate: date, meetingType: z.enum(["review", "tariff_negotiation", "aged_recovery", "dispute_escalation"]),
    hospitalAttendees: z.string().trim().max(500), payerAttendees: z.string().trim().max(500), summary: z.string().trim().min(1).max(4000),
    commitments: z.array(z.object({ title: z.string().trim().min(1).max(300), dueDate: optDate, amount: z.number().min(0).max(1e11).nullable() })).max(10),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const { data: meeting, error } = await sb.from("payer_meetings").insert({
      hospital_id: data.hospitalId, insurer_id: data.kind === "insurer" ? data.payerId : null, tpa_id: data.kind === "tpa" ? data.payerId : null,
      meeting_date: data.meetingDate, meeting_type: data.meetingType, hospital_attendees: data.hospitalAttendees || null,
      payer_attendees: data.payerAttendees || null, summary: data.summary, created_by: context.userId,
    }).select("id").maybeSingle();
    if (error || !meeting) return { ok: false as const, error: DENIED };
    if (data.commitments.length) {
      const { error: itemError } = await sb.from("payer_commitments").insert(data.commitments.map((c) => ({
        meeting_id: meeting.id, hospital_id: data.hospitalId, title: c.title, due_date: c.dueDate || null, amount: c.amount, updated_by: context.userId,
      })));
      if (itemError) {
        // Never leave minutes saved without the commitments the user entered.
        await sb.from("payer_meetings").delete().eq("id", meeting.id);
        return { ok: false as const, error: "The meeting could not be saved. Nothing was recorded; please try again." };
      }
    }
    return { ok: true as const };
  });

export const setCommitmentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), status: z.enum(["pending", "fulfilled", "broken"]) }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: saved, error } = await context.supabase.from("payer_commitments").update({ status: data.status, updated_by: context.userId }).eq("id", data.id).select("id");
    if (error || !saved?.length) return { ok: false as const, error: DENIED };
    return { ok: true as const };
  });
