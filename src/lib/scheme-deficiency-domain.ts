// Government scheme document checklists and CPD query types. Checklists are a hospital working aid,
// not official scheme rules; staff verify against the current scheme guidelines.
export const SCHEMES = { pmjay: "AB-PMJAY (TMS)", cghs: "CGHS", echs: "ECHS", state: "State scheme", other: "Other government scheme" } as const;
export type Scheme = keyof typeof SCHEMES;

export const SCENARIOS = {
  surgical: "Surgical package",
  implant: "Surgery with implant",
  icu: "ICU / critical care stay",
  emergency: "Emergency admission",
  medical: "Medical management",
} as const;
export type Scenario = keyof typeof SCENARIOS;

const BASE = ["Beneficiary ID / card copy", "Pre-auth approval or reference", "Admission notes with presenting complaints", "Discharge summary signed by treating doctor", "Final bill with breakup"];
const PACKS: Record<Scenario, string[]> = {
  surgical: ["Pre-op investigations supporting the indication", "OT notes with start/end time and procedure detail", "Anaesthesia record", "Histopathology report (where tissue removed)", "Pre-op and post-op clinical photographs"],
  implant: ["OT notes with start/end time", "Implant invoice", "Implant barcode / batch sticker", "Post-op X-ray or imaging showing implant", "Pre-op and post-op clinical photographs"],
  icu: ["Daily ICU progress notes by consultant", "Vitals / GCS charts for each ICU day", "ABG or key lab reports per day", "Ventilator / oxygen settings sheet (if used)", "Justification note for each extra ICU day"],
  emergency: ["Casualty / emergency card with arrival time", "Vitals on arrival", "Emergency justification note by treating doctor", "Intimation to scheme within allowed time"],
  medical: ["Diagnostic reports supporting the diagnosis", "Daily progress notes", "Drug chart", "Justification for length of stay"],
};
const SCHEME_EXTRA: Partial<Record<Scheme, string[]>> = {
  cghs: ["CGHS card and referral / permission letter"],
  echs: ["ECHS referral form from polyclinic"],
};

export function checklist(scheme: Scheme, scenario: Scenario): string[] {
  return [...BASE, ...PACKS[scenario], ...(SCHEME_EXTRA[scheme] ?? [])];
}

export function readiness(items: string[], done: Set<string>): { done: number; total: number; missing: string[] } {
  const missing = items.filter((i) => !done.has(i));
  return { done: items.length - missing.length, total: items.length, missing };
}

export type SchemeChecklist = { scheme: Scheme; scenario: Scenario; completed: string[]; updated_at?: string; verified_by?: string };

export function detectScheme(payer: string): Scheme | null {
  if (/\b(cghs)\b/i.test(payer)) return "cghs";
  if (/\b(echs)\b/i.test(payer)) return "echs";
  if (/pm[ -]?jay|ayushman|pradhan mantri/i.test(payer)) return "pmjay";
  return null;
}

export function submissionGate(saved: SchemeChecklist | null | undefined, payer: string) {
  const expected = detectScheme(payer);
  const scheme = expected ?? saved?.scheme;
  if (!scheme || !["pmjay", "cghs", "echs"].includes(scheme)) return { blocked: false, missing: [] as string[] };
  if (!saved || saved.scheme !== scheme || !(saved.scenario in SCENARIOS)) {
    return { blocked: true, missing: [`Save the ${SCHEMES[scheme]} document checklist first`] };
  }
  const missing = readiness(checklist(scheme, saved.scenario), new Set(saved.completed)).missing;
  return { blocked: missing.length > 0, missing };
}
