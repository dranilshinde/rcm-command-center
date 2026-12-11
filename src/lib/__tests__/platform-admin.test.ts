import { describe, expect, it } from "vitest";
import { broadcastDraft, fleetFilters, percentage, platformHome } from "../platform-admin";
import { assertPlatformAdmin } from "../platform-admin.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

describe("platform command tower", () => {
  it("sends Super Admin to the platform tower rather than the hospital dashboard", () => {
    expect(platformHome(true)).toBe("/admin");
  });
  it("retains the hospital home for non-platform staff", () => {
    expect(platformHome(false)).toBe("/dashboard");
  });
  it("refuses hospital staff even when they are signed in", async () => {
    const supabase = {
      rpc: async () => ({ data: false, error: null }),
    } as unknown as SupabaseClient<Database>;
    await expect(assertPlatformAdmin({ supabase, userId: "staff" })).rejects.toThrow(
      "Only platform Super Admins",
    );
  });
  it("fails closed if role validation errors", async () => {
    const supabase = {
      rpc: async () => ({ data: true, error: { message: "offline" } }),
    } as unknown as SupabaseClient<Database>;
    await expect(assertPlatformAdmin({ supabase, userId: "staff" })).rejects.toThrow(
      "Only platform Super Admins",
    );
  });
  it("permits a server-verified Super Admin", async () => {
    const supabase = {
      rpc: async () => ({ data: true, error: null }),
    } as unknown as SupabaseClient<Database>;
    await expect(assertPlatformAdmin({ supabase, userId: "admin" })).resolves.toBeUndefined();
  });
  it("bounds fleet pagination for large hospital networks", () => {
    expect(fleetFilters.safeParse({ page: 0 }).success).toBe(false);
    expect(fleetFilters.parse({ page: 400 }).page).toBe(400);
  });
  it("rejects invalid broadcast audiences and empty announcements", () => {
    expect(
      broadcastDraft.safeParse({ title: "", body: "", target_activity: "everyone" }).success,
    ).toBe(false);
  });
  it("reports measured adoption without inventing utilization for an empty network", () => {
    expect(percentage(3, 6)).toBe(50);
    expect(percentage(0, 0)).toBe(0);
  });
});
