import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Payer, Refs } from "./setup-workbook";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };
export async function setupReferences(ctx: Ctx, hospitalId: string) {
  const sb = ctx.supabase;
  const [{ data: admin, error: adminError }, { data: hospital, error: hospitalError }] = await Promise.all([
    sb.rpc("is_hospital_admin", { _user_id: ctx.userId, _hospital_id: hospitalId }),
    sb.from("hospitals").select("id, name").eq("id", hospitalId).is("deleted_at", null).single(),
  ]);
  if (adminError || hospitalError || !hospital || admin !== true) throw new Error("Only this hospital's administrator or the Super Admin can set up this hospital.");
  const payers: Payer[] = [];
  for (const table of ["tpas", "insurers"] as const) {
    for (let offset = 0; ; ) {
      const { data, error } = await sb.from(table).select("id, name").is("deleted_at", null).order("id").range(offset, offset + 249);
      if (error) throw new Error("Could not load the payer list. Please try again.");
      if (!data?.length) break;
      payers.push(...data.map((p) => ({ id: p.id, name: p.name, kind: table === "tpas" ? "tpa" as const : "insurer" as const })));
      offset += data.length;
      if (payers.length > 10_000) throw new Error("The payer list is too large for one setup workbook.");
    }
  }
  const { data: roles, error } = await sb.from("roles").select("key, name").in("role_level", ["hospital", "branch", "team"]).order("name").limit(200);
  if (error) throw new Error("Could not load the hospital roles.");
  const refs: Refs = { payers: payers.sort((a, b) => a.name.localeCompare(b.name)), roles: roles ?? [] };
  return { hospital, ...refs };
}
