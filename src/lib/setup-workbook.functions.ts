import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseSetupWorkbook } from "./setup-workbook";
import { setupReferences } from "./setup-workbook.server";

const cell = z.union([z.string().max(2100), z.number().finite(), z.boolean(), z.null()]);
const grid = z.array(z.array(cell).max(20)).max(620);
export const setupGridSchema = z.object({
  hospital: grid.optional(), contracts: grid.optional(), contacts: grid.optional(),
  limits: grid.optional(), targets: grid.optional(), team: grid.optional(),
}).strict();
const hospitalInput = z.object({ hospitalId: z.string().uuid() });

export const searchSetupHospitals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ q: z.string().trim().max(80).default("") }).parse(d))
  .handler(async ({ context, data }) => {
    let q = context.supabase.from("hospitals").select("id, name, city").is("deleted_at", null).order("name").order("id").limit(30);
    if (data.q) q = q.ilike("name", `%${data.q.replace(/[%_\\]/g, "")}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load hospitals.");
    return rows ?? [];
  });

export const getSetupReferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => hospitalInput.parse(d))
  .handler(async ({ context, data }) => setupReferences(context, data.hospitalId));

export const applySetupWorkbook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => hospitalInput.extend({ sheets: setupGridSchema }).parse(d))
  .handler(async ({ context, data }) => {
    const refs = await setupReferences(context, data.hospitalId);
    const clean = Object.fromEntries(Object.entries(data.sheets).filter(([, v]) => v !== undefined));
    const result = parseSetupWorkbook(clean, refs);
    if (result.issues.length) return { ok: false as const, issues: result.issues };
    const count = result.total - result.counts.team;
    if (!count) return { ok: true as const, saved: 0 };
    const { error } = await context.supabase.rpc("apply_hospital_setup", { _hospital: data.hospitalId, _data: JSON.parse(JSON.stringify(result.payload)) });
    if (error) throw new Error("Nothing was saved. Check your access to Hospital settings, Payers and SLA rules, then try again.");
    return { ok: true as const, saved: count };
  });
