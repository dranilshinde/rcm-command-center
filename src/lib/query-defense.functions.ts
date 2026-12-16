import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { looksIdentifying } from "./dpdp-shield";
import { bannedFound, styleAddendum } from "./ai-prompts";

export const draftQueryDefense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    claimId: z.string().uuid(), scheme: z.string().max(60), scenario: z.string().max(60),
    query: z.string().trim().min(5).max(4000), clinical: z.string().trim().max(8000),
    missing: z.array(z.string().max(200)).max(40), masked: z.record(z.string(), z.number()),
  }).parse(d))
  .handler(async ({ context, data }) => {
    if (looksIdentifying(`${data.query}\n${data.clinical}`)) return { ok: false as const, error: "Text still contains an identifier. Re-check the masked preview." };
    const sb = context.supabase;
    const { data: c } = await sb.from("claims").select("id, hospital_id").eq("id", data.claimId).maybeSingle();
    if (!c) return { ok: false as const, error: "Claim not found." };
    const { promptFor } = await import("./ai-prompts.server");
    const prompt = await promptFor(sb, "scheme_query_reply", c.hospital_id ?? null);
    if (!prompt.active) return { ok: false as const, error: "AI drafting for scheme replies is switched off in the AI Prompt Library." };
    try {
      const { draftDefense } = await import("./query-defense.server");
      const draft = await draftDefense(data, styleAddendum(prompt));
      if (!draft) return { ok: false as const, error: "No draft was produced. Please try again." };
      return { ok: true as const, draft, flagged: bannedFound(draft, prompt.banned) };
    } catch (e) {
      console.error("query defense failed", e);
      const status = (e as { httpStatus?: number }).httpStatus;
      return { ok: false as const, error: status === 402 ? "AI credits are used up for this workspace." : status === 429 ? "AI is busy. Try again in a minute." : "Draft could not be generated right now." };
    }
  });
