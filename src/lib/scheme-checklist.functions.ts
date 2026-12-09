import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checklist } from "./scheme-deficiency-domain";

export const saveSchemeChecklist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    claimId: z.string().uuid(),
    scheme: z.enum(["pmjay", "cghs", "echs", "state", "other"]),
    scenario: z.enum(["surgical", "implant", "icu", "emergency", "medical"]),
    completed: z.array(z.string().max(200)).max(40),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const items = checklist(data.scheme, data.scenario);
    const saved = {
      scheme: data.scheme, scenario: data.scenario,
      completed: [...new Set(data.completed)].filter((item) => items.includes(item)),
      updated_at: new Date().toISOString(), verified_by: context.userId,
    };
    const { data: row, error } = await context.supabase.from("claims")
      .update({ scheme_checklist: saved, updated_by: context.userId })
      .eq("id", data.claimId).select("id").maybeSingle();
    if (error || !row) throw new Error("Checklist could not be saved. Check your claim-edit access and try again.");
    return saved;
  });