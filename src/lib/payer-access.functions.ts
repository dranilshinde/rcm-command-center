import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canChangeStatus, hospitalLimit, payerAccountChange, payerInvite, type PayerAccount } from "./payer-access";
import { assertPlatformAdmin } from "./platform-admin.server";

export const listPayerAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ accounts: PayerAccount[]; capped: boolean }> => {
    await assertPlatformAdmin(context);
    const db = context.supabase;
    const { data: rows, error } = await db.from("payer_user_assignments")
      .select("id,user_id,tpa_id,insurer_id,payer_role,status,allowed_hospital_ids,created_at")
      .order("created_at", { ascending: false }).order("id").limit(501);
    if (error) throw new Error("Payer accounts could not be loaded.");
    const list = (rows ?? []).slice(0, 500);
    const ids = (pick: (r: (typeof list)[number]) => string | null) => [...new Set(list.map(pick).filter((v): v is string => !!v))];
    const hospitalIds = [...new Set(list.flatMap((r) => r.allowed_hospital_ids ?? []))];
    const none = { data: [] as { id: string; name: string }[] };
    const [profiles, tpas, insurers, hospitals] = await Promise.all([
      list.length ? db.from("profiles").select("id,full_name,email,onboarded_at").in("id", ids((r) => r.user_id)) : { data: [] },
      ids((r) => r.tpa_id).length ? db.from("tpas").select("id,name").in("id", ids((r) => r.tpa_id)) : none,
      ids((r) => r.insurer_id).length ? db.from("insurers").select("id,name").in("id", ids((r) => r.insurer_id)) : none,
      hospitalIds.length ? db.from("hospitals").select("id,name").in("id", hospitalIds) : none,
    ]);
    const person = new Map((profiles.data ?? []).map((p) => [p.id, p]));
    const names = new Map([...(tpas.data ?? []), ...(insurers.data ?? []), ...(hospitals.data ?? [])].map((p) => [p.id, p.name]));
    return {
      capped: (rows ?? []).length > 500,
      accounts: list.map((r) => ({
        id: r.id,
        name: person.get(r.user_id)?.full_name || "Name not recorded",
        email: person.get(r.user_id)?.email ?? "",
        payerKind: r.tpa_id ? "tpa" : "insurer",
        payerName: names.get(r.tpa_id ?? r.insurer_id ?? "") ?? "Unknown payer",
        payerRole: r.payer_role,
        status: r.status,
        hospitals: r.allowed_hospital_ids ? r.allowed_hospital_ids.map((h) => ({ id: h, name: names.get(h) ?? "Hospital removed" })) : null,
        signedInBefore: !!person.get(r.user_id)?.onboarded_at,
        createdAt: r.created_at,
      })),
    };
  });

export const getPayerChoices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlatformAdmin(context);
    const [tpas, insurers] = await Promise.all([
      context.supabase.from("tpas").select("id,name").is("deleted_at", null).order("name").limit(1000),
      context.supabase.from("insurers").select("id,name").is("deleted_at", null).order("name").limit(1000),
    ]);
    if (tpas.error || insurers.error) throw new Error("Insurers and TPAs could not be loaded.");
    return { tpas: tpas.data ?? [], insurers: insurers.data ?? [] };
  });

export const searchPayerHospitals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ search: z.string().trim().max(80) }).parse(i))
  .handler(async ({ context, data }) => {
    await assertPlatformAdmin(context);
    const term = data.search.replace(/[\\%_,()]/g, " ").trim();
    if (term.length < 2) return [];
    const { data: rows, error } = await context.supabase.from("hospitals").select("id,name,city")
      .is("deleted_at", null).ilike("name", `%${term}%`).order("name").limit(20);
    if (error) throw new Error("Hospitals could not be searched.");
    return rows ?? [];
  });

export const invitePayerUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => payerInvite.parse(i))
  .handler(async ({ context, data }): Promise<{ ok: true; invited: boolean } | { ok: false; error: string }> => {
    await assertPlatformAdmin(context);
    const db = context.supabase;
    const { data: payer } = await db.from(data.payerKind === "tpa" ? "tpas" : "insurers").select("id").eq("id", data.payerId).is("deleted_at", null).maybeSingle();
    if (!payer) return { ok: false, error: "That insurer or TPA is no longer available." };
    const limit = hospitalLimit(data.hospitalIds);
    if (limit) {
      const { count } = await db.from("hospitals").select("id", { count: "exact", head: true }).in("id", limit).is("deleted_at", null);
      if (count !== limit.length) return { ok: false, error: "One of the chosen hospitals is no longer available." };
    }
    const { findOrInvitePayerUser } = await import("./payer-access.server");
    const user = await findOrInvitePayerUser(data.email, data.fullName, data.redirectTo);
    if (!user) return { ok: false, error: "The invitation email could not be sent. Check the address and try again." };
    const { error } = await db.from("payer_user_assignments").insert({
      user_id: user.userId, payer_role: data.payerRole, allowed_hospital_ids: limit, created_by: context.userId, updated_by: context.userId,
      ...(data.payerKind === "tpa" ? { tpa_id: data.payerId } : { insurer_id: data.payerId }),
    });
    if (error) {
      if (error.code === "23505") return { ok: false, error: "This email is already linked to a payer. Change that account instead." };
      if (error.message.includes("staff account")) return { ok: false, error: "This email belongs to hospital or platform staff. Use a separate email for payer access." };
      return { ok: false, error: "The payer account could not be linked." };
    }
    return { ok: true, invited: user.invited };
  });

export const updatePayerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => payerAccountChange.parse(i))
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    await assertPlatformAdmin(context);
    const db = context.supabase;
    const { data: row } = await db.from("payer_user_assignments").select("status").eq("id", data.id).maybeSingle();
    if (!row) return { ok: false, error: "This payer account no longer exists." };
    if (row.status === "revoked") return { ok: false, error: "A revoked account cannot be changed. Invite the person again with a new email." };
    if (data.status && data.status !== row.status && !canChangeStatus(row.status, data.status)) return { ok: false, error: "That status change is not allowed." };
    const limit = data.hospitalIds ? hospitalLimit(data.hospitalIds) : undefined;
    if (limit) {
      const { count } = await db.from("hospitals").select("id", { count: "exact", head: true }).in("id", limit).is("deleted_at", null);
      if (count !== limit.length) return { ok: false, error: "One of the chosen hospitals is no longer available." };
    }
    const { error } = await db.from("payer_user_assignments").update({
      updated_by: context.userId,
      ...(data.status ? { status: data.status } : {}),
      ...(data.payerRole ? { payer_role: data.payerRole } : {}),
      ...(limit !== undefined ? { allowed_hospital_ids: limit } : {}),
    }).eq("id", data.id);
    if (error) return { ok: false, error: "The change could not be saved." };
    return { ok: true };
  });
