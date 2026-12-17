import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const getTimelyFiling = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const { data: allowed, error: permissionError } = await sb.rpc("has_permission", { _user_id: context.userId, _module: "claims", _action: "VIEW" });
    if (permissionError || !allowed) throw new Error("You do not have access to submission countdowns.");
    const { data: hospital, error: hospitalError } = await sb.from("hospitals").select("name").eq("id", data.hospitalId).is("deleted_at", null).maybeSingle();
    if (hospitalError || !hospital) throw new Error("Hospital unavailable in your access scope.");
    const rows = [];
    for (let offset = 0; ; ) {
      const { data: page, error } = await sb.from("claims").select("id, claim_code, hospital_id, status, claimed_amount, document_submitted_at, admissions(discharge_date, insurer_id, tpa_id, insurers(name), tpas(name))")
        .eq("hospital_id", data.hospitalId).is("deleted_at", null).is("document_submitted_at", null).in("status", ["draft", "ready"]).order("id").range(offset, offset + 499);
      if (error) throw new Error("Could not read all claims. Refresh to try again.");
      if (!page?.length) break;
      rows.push(...page); offset += page.length;
    }
    const { withFilingCountdown } = await import("./timely-filing.server");
    const generatedAt = new Date().toISOString();
    const items = await withFilingCountdown(sb, rows, Date.parse(generatedAt));
    return { hospital: hospital.name, generatedAt, items };
  });
