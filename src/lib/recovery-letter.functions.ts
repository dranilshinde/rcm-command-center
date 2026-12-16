import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { looksIdentifying } from "./dpdp-shield";
import { letterBrief } from "./recovery-letter";
import { bannedFound, letterFeature, styleAddendum } from "./ai-prompts";

export const draftRecoveryLetter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    denialId: z.string().uuid(), level: z.enum(["l1", "l2", "l3"]),
    reason: z.string().trim().max(4000), notes: z.string().trim().max(6000),
    enclosures: z.array(z.string().max(80)).max(20),
  }).parse(d))
  .handler(async ({ context, data }) => {
    if (looksIdentifying(`${data.reason}\n${data.notes}`)) return { ok: false as const, error: "Text still contains a personal identifier. Re-check the masked preview." };
    const sb = context.supabase;
    const { data: row } = await sb.from("denials")
      .select("kind, category, amount, recovered_amount, claim_id, claims(hospital_id, claim_code, external_claim_no, claimed_amount, approved_amount, settled_amount, tds_amount, adjusted_amount, hospitals(name), admissions(insurers(name), tpas(name)))")
      .eq("id", data.denialId).maybeSingle();
    const d = row as any;
    if (!d?.claims) return { ok: false as const, error: "Recovery record not found." };
    const { promptFor } = await import("./ai-prompts.server");
    const prompt = await promptFor(sb, letterFeature(d.kind), d.claims.hospital_id ?? null);
    if (!prompt.active) return { ok: false as const, error: "AI drafting for this letter is switched off in the AI Prompt Library." };
    const { data: pays } = await sb.from("claim_payments").select("amount, tds_amount, utr_number, payment_date").eq("claim_id", d.claim_id).order("payment_date").limit(20);
    const c = d.claims;
    const brief = letterBrief({
      kind: d.kind, category: d.category, atStake: d.amount, recovered: d.recovered_amount,
      claimCode: c.claim_code, externalClaimNo: c.external_claim_no, hospital: c.hospitals?.name ?? null,
      payer: c.admissions?.tpas?.name ?? c.admissions?.insurers?.name ?? null,
      claimed: c.claimed_amount, approved: c.approved_amount, settled: c.settled_amount, tds: c.tds_amount, adjusted: c.adjusted_amount,
      payments: (pays ?? []).map((p) => ({ amount: p.amount, tds: p.tds_amount, utr: p.utr_number, date: p.payment_date })),
    }, data.level, data.reason, data.notes, data.enclosures);
    try {
      const { draftLetter } = await import("./recovery-letter.server");
      const draft = await draftLetter(brief.input, styleAddendum(prompt));
      if (!draft) return { ok: false as const, error: "No draft was produced. Please try again." };
      return { ok: true as const, draft, tokens: brief.tokens, flagged: bannedFound(draft, prompt.banned) };
    } catch (e) {
      console.error("recovery letter failed", e);
      const status = (e as { httpStatus?: number }).httpStatus;
      return { ok: false as const, error: status === 402 ? "AI credits are used up for this workspace." : status === 429 ? "AI is busy. Try again in a minute." : "Draft could not be generated right now." };
    }
  });
