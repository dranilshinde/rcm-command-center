import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  broadcastDraft,
  broadcastHistorySchema,
  fleetFilters,
  fleetSchema,
  pulseSchema,
} from "./platform-admin";
import { assertPlatformAdmin } from "./platform-admin.server";

export const getPlatformPulse = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlatformAdmin(context);
    const { data, error } = await context.supabase.rpc("platform_pulse");
    if (error) throw new Error("Network measurements could not be loaded. Please retry.");
    return pulseSchema.parse(data);
  });
export const getPlatformFleet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => fleetFilters.parse(input))
  .handler(async ({ context, data }) => {
    await assertPlatformAdmin(context);
    const { data: rows, error } = await context.supabase.rpc("platform_fleet", {
      _search: data.search,
      _state: data.state,
      _status: data.status,
      _activity: data.activity,
      _page: data.page,
    });
    if (error) throw new Error("The hospital fleet could not be loaded.");
    return fleetSchema.parse(rows);
  });
export const getBroadcastHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ page: z.number().int().min(1).max(100000) }).parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertPlatformAdmin(context);
    const { data: rows, error } = await context.supabase.rpc("platform_broadcast_history", {
      _page: data.page,
    });
    if (error) throw new Error("Broadcast history could not be loaded.");
    return broadcastHistorySchema.parse(rows);
  });
export const getBroadcastGroups = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ search: z.string().trim().max(120) }).parse(input))
  .handler(async ({ context, data }) => {
    await assertPlatformAdmin(context);
    const { data: rows, error } = await context.supabase
      .from("hospital_groups")
      .select("id,name")
      .is("deleted_at", null)
      .ilike("name", `%${data.search}%`)
      .order("name")
      .limit(50);
    if (error) throw new Error("Hospital groups could not be loaded.");
    return rows ?? [];
  });
export const saveBroadcastDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => broadcastDraft.parse(input))
  .handler(async ({ context, data }) => {
    await assertPlatformAdmin(context);
    const { data: row, error } = await context.supabase
      .from("platform_broadcasts")
      .insert({ ...data, created_by: context.userId })
      .select("id")
      .single();
    if (error || !row) throw new Error("The broadcast draft could not be saved.");
    return row;
  });
export const publishBroadcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), confirm: z.boolean() }).parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertPlatformAdmin(context);
    const { data: result, error } = await context.supabase.rpc("publish_platform_broadcast", {
      _id: data.id,
      _confirm: data.confirm,
    });
    if (error)
      throw new Error(
        "No matching recipients, or this draft has already been published. Refresh and check the audience.",
      );
    return z.object({ recipients: z.number(), published: z.boolean() }).parse(result);
  });
