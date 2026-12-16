// Reads the prompt setting that applies to a hospital, as the signed-in user (RLS).
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePrompt, type PromptFeature, type PromptRow } from "./ai-prompts";

export async function promptFor(sb: SupabaseClient<any>, feature: PromptFeature, hospitalId: string | null) {
  let q = sb.from("ai_prompt_settings").select("feature_key, hospital_id, house_style, banned_phrases, is_active").eq("feature_key", feature);
  q = hospitalId ? q.or(`hospital_id.is.null,hospital_id.eq.${hospitalId}`) : q.is("hospital_id", null);
  const { data } = await q;
  return resolvePrompt((data ?? []) as PromptRow[], feature, hospitalId);
}
