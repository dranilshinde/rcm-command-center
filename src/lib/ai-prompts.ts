// Editable AI prompt library: admins tune house style and banned phrases per letter type.
// The fixed privacy and no-invented-facts rules stay in code and always come first.
export const PROMPT_FEATURES = {
  denial_appeal: "Denial appeal letter",
  short_payment_dispute: "Short-payment dispute letter",
  scheme_query_reply: "Government scheme query reply",
} as const;
export type PromptFeature = keyof typeof PROMPT_FEATURES;
export type PromptRow = { feature_key: string; hospital_id: string | null; house_style: string; banned_phrases: string[]; is_active: boolean };
export type ResolvedPrompt = { active: boolean; houseStyle: string; banned: string[]; source: "hospital" | "platform" | "built-in" };

export const letterFeature = (kind: string): PromptFeature => (kind === "denial" ? "denial_appeal" : "short_payment_dispute");

/** A hospital's own setting replaces the platform default; with neither, the built-in wording is used. */
export function resolvePrompt(rows: PromptRow[], feature: PromptFeature, hospitalId: string | null): ResolvedPrompt {
  const mine = rows.filter((r) => r.feature_key === feature);
  const row = (hospitalId ? mine.find((r) => r.hospital_id === hospitalId) : undefined) ?? mine.find((r) => r.hospital_id === null);
  if (!row) return { active: true, houseStyle: "", banned: [], source: "built-in" };
  return { active: row.is_active, houseStyle: row.house_style.trim(), banned: cleanPhrases(row.banned_phrases), source: row.hospital_id ? "hospital" : "platform" };
}

export const cleanPhrases = (list: string[]) => [...new Set(list.map((p) => p.trim()).filter((p) => p.length >= 2))].slice(0, 40);

/** Text appended after the fixed rules; never able to override them. */
export function styleAddendum(p: ResolvedPrompt): string {
  const parts: string[] = [];
  if (p.houseStyle) parts.push(`Hospital house style, to follow only where it does not conflict with any rule above: ${p.houseStyle}`);
  if (p.banned.length) parts.push(`Never use these phrases: ${p.banned.map((b) => `"${b}"`).join(", ")}.`);
  return parts.join(" ");
}

export const bannedFound = (text: string, banned: string[]) => banned.filter((b) => text.toLowerCase().includes(b.toLowerCase()));
