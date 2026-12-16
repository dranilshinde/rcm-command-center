// Drafts a denial appeal or short-payment dispute letter from a de-identified brief only.
import { streamResponse } from "@lovable.dev/ai-gateway";

export async function draftLetter(input: string, addendum = ""): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: [
      "You draft formal letters from an Indian hospital's insurance desk to a TPA or insurer, contesting a claim denial or a short payment.",
      "The brief is de-identified: keep every bracketed token such as [PATIENT], [CLAIM_NO] or [UTR_1] exactly as written and never invent names, numbers or identifiers.",
      "Use only the facts and rupee figures in the brief, exactly as given. Do not invent policy clauses, MOU or tariff terms, circular numbers, dates, clinical details or deadlines; where a needed fact is missing write [TO BE FILLED BY HOSPITAL].",
      "Match firmness to the addressee: first appeal is factual and cooperative; grievance escalation is firm and asks for a written, itemised reason; final notice states that the hospital will approach the Insurance Ombudsman if unresolved.",
      "For a short payment, set out billed, approved, received, TDS and the unpaid balance, ask for the itemised deduction break-up and release of the balance. For a denial, answer the payer's stated reason point by point using the hospital's points.",
      "Format: subject line, salutation, short numbered paragraphs, list of enclosures (only those confirmed), closing with 'Authorised Signatory' and the hospital name. Plain text, no markdown, at most 260 words.",
    ].concat(addendum ? [addendum] : []).join(" "),
    input,
  });
  let out = "";
  for await (const ev of stream) if (ev.type === "response.output_text.delta") out += ev.delta;
  return out.trim();
}
