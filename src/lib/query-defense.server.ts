// Drafts a reply to a government scheme (CPD/SNA) query from de-identified text only.
import { streamResponse } from "@lovable.dev/ai-gateway";

export async function draftDefense(p: { scheme: string; scenario: string; query: string; clinical: string; missing: string[] }, addendum = ""): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: [
      "You draft formal hospital replies to Indian government health scheme claim queries (CPD / SNA / TPA).",
      "Text is de-identified: keep every bracketed token such as [PATIENT] or [AADHAAR_1] exactly as written, and never invent names or identifiers.",
      "Use only clinical facts given. Do not invent vitals, dates, lab values, guideline clause numbers or policy terms; where a fact is needed but missing write [TO BE FILLED BY HOSPITAL].",
      "Structure: 1. Reply to query (2-4 sentences). 2. Clinical justification and timeline. 3. Applicable guideline (name the scheme's standard treatment guideline generically for staff to verify). 4. Documents enclosed (numbered list). Plain text, no markdown tables.",
    ].concat(addendum ? [addendum] : []).join(" "),
    input: `Scheme: ${p.scheme}\nCase type: ${p.scenario}\nQuery raised:\n${p.query}\n\nClinical summary:\n${p.clinical}\n\nDocuments not yet confirmed by staff: ${p.missing.join("; ") || "none"}`,
  });
  let out = "";
  for await (const ev of stream) if (ev.type === "response.output_text.delta") out += ev.delta;
  return out.trim();
}
