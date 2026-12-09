// DPDP privacy shield: masks personal identifiers before any text leaves the browser for AI drafting.
// The token map stays in the caller's memory; only masked text is sent to the server.
export type ShieldResult = { masked: string; map: Record<string, string>; counts: Record<string, number> };

type Rule = { kind: string; re: RegExp; mask: (m: string, n: number) => string };

const RULES: Rule[] = [
  { kind: "email", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, mask: (_m, n) => `[EMAIL_${n}]` },
  { kind: "abha", re: /\b\d{2}-\d{4}-\d{4}-\d{4}\b/g, mask: (_m, n) => `[ABHA_${n}]` },
  { kind: "aadhaar", re: /\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g, mask: (_m, n) => `[AADHAAR_${n}]` },
  { kind: "phone", re: /(?:\+91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, mask: (_m, n) => `[PHONE_${n}]` },
  { kind: "beneficiary", re: /\b(?:PMJAY|BIS|CGHS|ECHS)[-\s:]?[A-Z0-9]{6,}\b/gi, mask: (_m, n) => `[BENEFICIARY_${n}]` },
  { kind: "pincode", re: /\b[1-9]\d{5}\b/g, mask: (_m, n) => `[PIN_${n}]` },
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** names: known people (patient, doctors) to replace with role tokens such as PATIENT or DOCTOR_1. */
export function shield(text: string, names: { token: string; value: string | null | undefined }[] = []): ShieldResult {
  const map: Record<string, string> = {};
  const counts: Record<string, number> = {};
  let out = text;
  for (const { token, value } of names) {
    const v = value?.trim();
    if (!v || v.length < 3) continue;
    const parts = [v, ...v.split(/\s+/).filter((p) => p.length >= 3)];
    for (const p of parts) {
      const re = new RegExp(`\\b${esc(p)}\\b`, "gi");
      if (re.test(out)) {
        out = out.replace(re, `[${token}]`);
        map[`[${token}]`] = v;
        counts["name"] = (counts["name"] ?? 0) + 1;
      }
    }
  }
  for (const r of RULES) {
    const seen = new Map<string, string>();
    out = out.replace(r.re, (m) => {
      const prior = seen.get(m);
      if (prior) return prior;
      const t = r.mask(m, seen.size + 1);
      seen.set(m, t); map[t] = m;
      counts[r.kind] = (counts[r.kind] ?? 0) + 1;
      return t;
    });
  }
  return { masked: out, map, counts };
}

/** True when text still contains something that looks like a raw identifier (server-side guard). */
export function looksIdentifying(text: string): boolean {
  return RULES.filter((r) => r.kind !== "pincode").some((r) => new RegExp(r.re.source, r.re.flags).test(text));
}

export function rehydrate(text: string, map: Record<string, string>): string {
  let out = text;
  for (const [t, v] of Object.entries(map)) out = out.split(t).join(v);
  return out;
}
