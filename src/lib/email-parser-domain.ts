// Deterministic payer-email parser (no AI). Proposes claim changes for staff review; never applies them.

export type ParsedEventType = "query" | "approval" | "denial" | "settlement" | "acknowledgement" | "other";
export type ProposedChanges = { status?: "under_processing" | "query" | "approved" | "partially_rejected" | "denied"; approved_amount?: number; query_text?: string; query_due_at?: string };
export type ParsedEmail = { eventType: ParsedEventType; changes: ProposedChanges; confidence: "low" | "medium" | "high"; facts: string[]; payer?: string; requestType?: RequestType };
export type RequestType = "pre_auth" | "enhancement" | "final_approval" | "reimbursement";

/** Known Indian TPA/insurer sender domains. Identifies the payer pack; never matches a claim by itself. */
const PAYER_PACKS: { name: string; domains: string[] }[] = [
  { name: "Medi Assist", domains: ["mediassist.in", "mediassistindia.com"] },
  { name: "Paramount TPA", domains: ["paramounttpa.com"] },
  { name: "FHPL", domains: ["fhpl.net"] },
  { name: "MDIndia", domains: ["mdindia.com", "mdindiaonline.com"] },
  { name: "Vidal Health", domains: ["vidalhealth.com", "vidalhealthtpa.com"] },
  { name: "Health India TPA", domains: ["healthindiatpa.com"] },
  { name: "Raksha TPA", domains: ["rakshatpa.com"] },
  { name: "Heritage Health", domains: ["heritagehealthtpa.com"] },
  { name: "Ericson TPA", domains: ["ericsontpa.com"] },
  { name: "Good Health TPA", domains: ["goodhealthtpa.com"] },
  { name: "Star Health", domains: ["starhealth.in"] },
  { name: "HDFC ERGO", domains: ["hdfcergo.com"] },
  { name: "ICICI Lombard", domains: ["icicilombard.com"] },
  { name: "Care Health", domains: ["careinsurance.com", "religarehealthinsurance.com"] },
  { name: "Niva Bupa", domains: ["nivabupa.com", "maxbupa.com"] },
  { name: "Aditya Birla Health", domains: ["adityabirlacapital.com"] },
  { name: "Bajaj Allianz", domains: ["bajajallianz.co.in"] },
  { name: "Tata AIG", domains: ["tataaig.com"] },
  { name: "New India Assurance", domains: ["newindia.co.in"] },
  { name: "United India", domains: ["uiic.co.in"] },
  { name: "National Insurance", domains: ["nic.co.in"] },
  { name: "Oriental Insurance", domains: ["orientalinsurance.co.in"] },
];

export function payerFromSender(sender: string | null | undefined): string | null {
  const domain = sender?.toLowerCase().split("@")[1]?.trim();
  if (!domain) return null;
  return PAYER_PACKS.find((p) => p.domains.some((d) => domain === d || domain.endsWith(`.${d}`)))?.name ?? null;
}

function requestType(t: string): RequestType | null {
  if (/enhancement/.test(t)) return "enhancement";
  if (/final\s+(?:bill\s+)?(?:approval|authori[sz]ation)|discharge\s+approval/.test(t)) return "final_approval";
  if (/pre[-\s]?auth|preauthori[sz]ation|initial\s+approval|cashless\s+request/.test(t)) return "pre_auth";
  if (/reimbursement/.test(t)) return "reimbursement";
  return null;
}
const REQUEST_LABEL: Record<RequestType, string> = { pre_auth: "Pre-authorisation", enhancement: "Enhancement", final_approval: "Final / discharge approval", reimbursement: "Reimbursement" };

const AMOUNT = String.raw`(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)`;

function money(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** First sentence-ish window around a match, collapsed to one line. */
function excerpt(text: string, index: number, max = 600): string {
  const start = Math.max(0, text.lastIndexOf("\n", index - 1) + 1);
  return text.slice(start, start + max).replace(/\s+/g, " ").trim();
}

export function parsePayerEmail(input: { subject: string; body: string; attachmentText?: string; receivedAt: string; matchedClaims: number; senderEmail?: string | null }): ParsedEmail {
  const r = parseCore(input);
  const payer = payerFromSender(input.senderEmail);
  const t = [input.subject, input.body, input.attachmentText ?? ""].join("\n").toLowerCase();
  const rt = requestType(t);
  const facts = [...r.facts];
  if (payer) facts.unshift(`Sender is a known payer: ${payer}`);
  if (rt) facts.push(`Request type: ${REQUEST_LABEL[rt]}`);
  const ded = money([input.subject, input.body, input.attachmentText ?? ""].join("\n").match(new RegExp(String.raw`(?:deduct(?:ed|ion)s?|disallowed|non[-\s]?payable)\s*(?:amount|amt)?\s*(?:of|is|:|-)?\s*` + AMOUNT, "i"))?.[1]);
  if (ded) facts.push(`Deduction ₹${ded.toLocaleString("en-IN")} (record in the deduction ledger after review)`);
  // A known payer sender raises medium to high only when exactly one claim matched.
  const confidence = payer && r.confidence === "medium" && input.matchedClaims === 1 && r.eventType !== "other" ? "high" : r.confidence;
  const out: ParsedEmail = { ...r, facts, confidence };
  if (payer) out.payer = payer;
  if (rt) out.requestType = rt;
  return out;
}

function parseCore(input: { subject: string; body: string; attachmentText?: string; receivedAt: string; matchedClaims: number }): ParsedEmail {
  const full = [input.subject, input.body, input.attachmentText ?? ""].join("\n");
  const t = full.toLowerCase();
  const facts: string[] = [];
  const utr = full.match(/\b(?:utr|neft|rtgs|transaction)\s*(?:no\.?|number|ref(?:erence)?)?\s*[:#-]?\s*([A-Z0-9]{10,22})\b/i)?.[1];
  const single = input.matchedClaims === 1;

  const denial = t.search(/repudiat|claim\s+(?:is\s+|has\s+been\s+)?(?:rejected|denied|declined)|not\s+(?:payable|admissible)\s+under|regret\s+to\s+inform/);
  if (denial >= 0) {
    facts.push(`Denial wording: “${excerpt(full, denial, 240)}”`);
    return { eventType: "denial", changes: { status: "denied" }, confidence: single ? "high" : "medium", facts };
  }

  if (utr || /\b(?:payment|amount)\s+(?:has\s+been\s+)?(?:processed|released|credited|remitted|transferred)|claim\s+(?:is\s+|has\s+been\s+)?settled/.test(t)) {
    if (utr) facts.push(`UTR ${utr}`);
    const paid = money(full.match(new RegExp(String.raw`(?:paid|settled|net\s+payable|credited|transferred|remitted)\s*(?:amount|amt)?\s*(?:of|is|:|-)?\s*` + AMOUNT, "i"))?.[1]);
    if (paid) facts.push(`Amount ₹${paid.toLocaleString("en-IN")}`);
    facts.push("Money is posted only through Bank & Reconciliation");
    return { eventType: "settlement", changes: {}, confidence: utr ? "high" : "medium", facts };
  }

  const query = t.search(/\bquery\b|deficiency|additional\s+(?:documents?|information|details)|kindly\s+(?:provide|submit|share|send)|pending\s+documents?|shortfall\s+documents?/);
  if (query >= 0) {
    const days = Number(t.match(/within\s+(\d{1,2})\s*(?:working\s+)?days?/)?.[1] ?? NaN);
    const changes: ProposedChanges = { status: "query", query_text: excerpt(full, query) };
    if (Number.isFinite(days) && days > 0) {
      changes.query_due_at = new Date(Date.parse(input.receivedAt) + days * 86_400_000).toISOString();
      facts.push(`Reply due within ${days} days`);
    }
    return { eventType: "query", changes, confidence: single ? "high" : "medium", facts };
  }

  const approval = t.search(/(?:final\s+)?approv(?:ed|al)|authori[sz]ation\s+(?:letter|granted|approved)|sanctioned|admitted\s+for\s+payment/);
  if (approval >= 0) {
    const amt = money(full.match(new RegExp(String.raw`(?:approved|sanctioned|authori[sz]ed|admissible|payable)\s*(?:amount|amt)?\s*(?:of|is|:|-)?\s*` + AMOUNT, "i"))?.[1]);
    const partial = /partial(?:ly)?\s+(?:approv|reject|settl)|deduct(?:ed|ion)/.test(t);
    const changes: ProposedChanges = { status: partial ? "partially_rejected" : "approved" };
    if (amt && single) changes.approved_amount = amt;
    if (amt) facts.push(`Approved amount ₹${amt.toLocaleString("en-IN")}${single ? "" : " (not proposed: email names several claims)"}`);
    if (partial) facts.push("Deduction / partial wording found");
    return { eventType: "approval", changes, confidence: amt && single ? "high" : "medium", facts };
  }

  if (/acknowledg|received\s+(?:your|the)\s+(?:claim|documents?)|under\s+(?:process|review|processing)/.test(t)) {
    return { eventType: "acknowledgement", changes: { status: "under_processing" }, confidence: "medium", facts: ["Payer acknowledged / processing"] };
  }
  return { eventType: "other", changes: {}, confidence: "low", facts };
}
