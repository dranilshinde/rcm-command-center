// AI fallback for payer emails the rules cannot read. Produces a suggestion only; staff must apply it in Email Review.
import { streamResponse } from "@lovable.dev/ai-gateway";
import type { ParsedEventType, ProposedChanges } from "./email-parser-domain";

export type AiExtraction = {
  claim_refs: string[]; event_type: ParsedEventType; approved_amount: number | null; paid_amount: number | null;
  deduction_amount: number | null; utr: string | null; query_text: string | null; summary: string;
};

const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["claim_refs", "event_type", "approved_amount", "paid_amount", "deduction_amount", "utr", "query_text", "summary"],
  properties: {
    claim_refs: { type: "array", items: { type: "string" }, description: "Claim / CCN / AL / IP numbers copied exactly as written" },
    event_type: { type: "string", enum: ["query", "approval", "denial", "settlement", "acknowledgement", "other"] },
    approved_amount: { type: ["number", "null"] }, paid_amount: { type: ["number", "null"] }, deduction_amount: { type: ["number", "null"] },
    utr: { type: ["string", "null"] }, query_text: { type: ["string", "null"] }, summary: { type: "string", description: "One sentence" },
  },
} as const;

export async function aiExtract(text: string): Promise<AiExtraction | null> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: "You read Indian TPA/insurer emails to hospitals. Extract only what is written. Copy claim references exactly. Amounts in rupees as plain numbers. Use null when absent. Never guess.",
      input: text.slice(0, 20_000),
      text: { format: { type: "json_schema", name: "payer_email", schema: SCHEMA, strict: true } },
    });
    let out = "";
    for await (const ev of stream) if (ev.type === "response.output_text.delta") out += ev.delta;
    return JSON.parse(out) as AiExtraction;
  } catch (e) { console.error("AI email fallback failed", e); return null; }
}

/** Keep only AI claim refs that literally appear in the email (guards against invented numbers). */
export function verifiedRefs(ai: AiExtraction, text: string): string[] {
  return [...new Set(ai.claim_refs.map((r) => r.trim()).filter((r) => r.length >= 4 && text.includes(r)))].slice(0, 20);
}

/** Same safety as the rules: no money posting, approved amount only for one claim, AI confidence never "high". */
export function aiProposal(ai: AiExtraction, matchedClaims: number, receivedAt: string): { changes: ProposedChanges; facts: string[] } {
  const facts = [`AI suggestion: ${ai.summary.slice(0, 300)}`];
  const changes: ProposedChanges = {};
  if (ai.event_type === "denial") changes.status = "denied";
  if (ai.event_type === "query") { changes.status = "query"; if (ai.query_text) changes.query_text = ai.query_text.slice(0, 600); }
  if (ai.event_type === "acknowledgement") changes.status = "under_processing";
  if (ai.event_type === "approval") {
    changes.status = ai.deduction_amount ? "partially_rejected" : "approved";
    if (ai.approved_amount && ai.approved_amount > 0 && matchedClaims === 1) changes.approved_amount = ai.approved_amount;
  }
  if (ai.approved_amount) facts.push(`Approved ₹${ai.approved_amount.toLocaleString("en-IN")}`);
  if (ai.paid_amount) facts.push(`Paid ₹${ai.paid_amount.toLocaleString("en-IN")} (post via Bank & Reconciliation)`);
  if (ai.deduction_amount) facts.push(`Deduction ₹${ai.deduction_amount.toLocaleString("en-IN")}`);
  if (ai.utr) facts.push(`UTR ${ai.utr}`);
  void receivedAt;
  return { changes, facts };
}
