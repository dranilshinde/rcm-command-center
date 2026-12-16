import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PROMPT_FEATURES, cleanPhrases } from "./ai-prompts";

const scope = z.string().uuid().nullable();

export const listPromptSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: scope }).parse(d))
  .handler(async ({ context, data }) => {
    let q = context.supabase.from("ai_prompt_settings").select("feature_key, hospital_id, house_style, banned_phrases, is_active, updated_at");
    q = data.hospitalId ? q.or(`hospital_id.is.null,hospital_id.eq.${data.hospitalId}`) : q.is("hospital_id", null);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load the prompt library.");
    return rows ?? [];
  });

export const savePromptSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    hospitalId: scope, feature: z.enum(Object.keys(PROMPT_FEATURES) as [string, ...string[]]),
    houseStyle: z.string().trim().max(4000), banned: z.array(z.string().max(120)).max(60), active: z.boolean(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("ai_prompt_settings").upsert({
      hospital_id: data.hospitalId, feature_key: data.feature, house_style: data.houseStyle,
      banned_phrases: cleanPhrases(data.banned), is_active: data.active, updated_by: context.userId,
    }, { onConflict: "feature_key,hospital_id" });
    if (error) return { ok: false as const, error: data.hospitalId ? "Only this hospital's admins can change its prompt settings." : "Only platform Super Admins can change the platform default." };
    return { ok: true as const };
  });
