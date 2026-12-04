import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { extractClaimRef, type PlanQuery, type PlanSpoc } from "./action-plan-domain";
import { buildExecutiveReport, executiveIntent, executivePayerMatches, executivePeriod, unmatchedExecutiveSubject, type ExecutiveClaim, type ExecutivePayment, type ExecutiveReceipt, type ExecutiveTask } from "./executive-companion-domain";

const CLAIM_COLS = "id, claim_code, status, claim_date, document_submitted_at, payment_date, claimed_amount, approved_amount, settled_amount, tds_amount, adjusted_amount, short_payment, escalation_level, sla_due_at, readiness_gaps, readiness_score, external_claim_no, profiles:assigned_to(full_name), admissions!inner(ip_number, insurer_id, tpa_id, department_id, insurers(name), tpas(name), departments(name))";
async function pages<T>(read: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await read(offset);
    if (result.error) throw new Error("Some required records could not be read. No partial answer was generated.");
    all.push(...(result.data ?? []));
    if ((result.data?.length ?? 0) < 500) return all;
  }
}
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s, "Enter a valid date");
export const getActionPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ text: z.string().trim().min(2).max(300), hospitalId: z.string().uuid(), from: date.optional(), to: date.optional() })
    .refine(d => Boolean(d.from) === Boolean(d.to) && (!d.from || !d.to || d.from <= d.to), "Select a valid start and end date").parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const modules = ["ar", "claims", "queries", "work_queue", "settlements", "reconciliation", "payers"];
    const grants = await Promise.all(modules.map(async module => {
      const r = await sb.rpc("has_permission", { _user_id: context.userId, _module: module, _action: "VIEW" });
      if (r.error) throw new Error("Could not verify your access. Please try again.");
      return [module, Boolean(r.data)] as const;
    }));
    const allowed = Object.fromEntries(grants);
    if (!allowed['ar'] || !allowed['claims']) throw new Error("Executive answers require AR and Claims viewing access.");
    const hospital = await sb.from("hospitals").select("id, name").eq("id", data.hospitalId).is("deleted_at", null).maybeSingle();
    if (hospital.error || !hospital.data) throw new Error("This hospital is unavailable in your access scope.");
    const generatedAt = new Date().toISOString(), now = Date.parse(generatedAt);
    const period = executivePeriod(data.text, now, data.from && data.to ? { from: data.from, to: data.to } : undefined);
    const ref = extractClaimRef(data.text);
    const [tpas, insurers, departments] = await Promise.all([
      pages(o => sb.from("tpas").select("id, name").is("deleted_at", null).order("id").range(o,o+499)),
      pages(o => sb.from("insurers").select("id, name").is("deleted_at", null).order("id").range(o,o+499)),
      pages(o => sb.from("departments").select("id, name").eq("hospital_id", data.hospitalId).is("deleted_at", null).order("id").range(o,o+499)),
    ]);
    const matches = ref ? [] : executivePayerMatches(data.text, [...tpas.map(p => ({ ...p, col: "tpa_id" as const })), ...insurers.map(p => ({ ...p, col: "insurer_id" as const }))]);
    if (matches.length > 1) return { kind: "none" as const, speech: `More than one payer matches. Use its full recorded name: ${matches.map(p => p.name).join("; ")}. No payer totals were combined or substituted.` };
    const payer = matches[0] ?? null;
    const department = ref ? null : [...departments].sort((a,b) => b.name.length-a.name.length).find(d => ` ${data.text.toLowerCase().replace(/[^a-z0-9 ]/g," ")} `.includes(` ${d.name.toLowerCase()} `));
    const unmatched = !ref && !payer && !department ? unmatchedExecutiveSubject(data.text) : null;
    if (unmatched) return { kind: "none" as const, speech: `No accessible payer or department matches “${unmatched}” in ${hospital.data.name}. Use its recorded name; no whole-hospital answer was substituted.` };
    const intent = ref ? "overview" : executiveIntent(data.text) ?? (payer || department ? "overview" : null);
    if (!intent) return { kind: "none" as const, speech: "This question is not supported yet. Ask about a claim reference, named TPA or insurer, department, collections, risk signals, owners or trends." };
    if ((intent === "collections" || intent === "trends") && !allowed['settlements']) throw new Error("Collections and financial trends require Settlements viewing access.");
    let raw = await pages(o => {
      let q = sb.from("claims").select(CLAIM_COLS).eq("hospital_id",data.hospitalId).is("deleted_at",null);
      if (ref) q = q.or(`claim_code.eq.${ref},external_claim_no.eq.${ref},initial_claim_no.eq.${ref}`);
      if (payer) q = q.eq(`admissions.${payer.col}`,payer.id);
      if (department) q = q.eq("admissions.department_id",department.id);
      return q.order("id").range(o,o+499);
    });
    if (ref && !raw.length) raw = await pages(o => sb.from("claims").select(CLAIM_COLS).eq("hospital_id",data.hospitalId).is("deleted_at",null).eq("admissions.ip_number",ref).order("id").range(o,o+499));
    if (ref && raw.length !== 1) return { kind: "none" as const, speech: raw.length ? "More than one claim matches this reference. Use its unique RCM claim number." : `No claim ${ref} was found in ${hospital.data.name}.` };
    const claims: ExecutiveClaim[] = raw.map((c: any) => ({
      id: c.id, claim_code: c.claim_code, status: c.status, claim_date: c.claim_date, document_submitted_at: c.document_submitted_at,
      payment_date: c.payment_date, claimed_amount: Number(c.claimed_amount), approved_amount: Number(c.approved_amount),
      settled_amount: Number(c.settled_amount), tds_amount: Number(c.tds_amount), adjusted_amount: Number(c.adjusted_amount),
      short_payment: c.short_payment, escalation_level: c.escalation_level, owner: c.profiles?.full_name ?? null,
      department: c.admissions?.departments?.name ?? null, payer: c.admissions?.tpas?.name ?? c.admissions?.insurers?.name ?? null,
      sla_due_at: c.sla_due_at, readiness_score: c.readiness_score, external_claim_no: c.external_claim_no,
      readiness_gaps: Array.isArray(c.readiness_gaps) ? c.readiness_gaps.filter((g: any) => typeof g?.label === "string").map((g: any) => ({ label: g.label })) : [],
    }));
    const queries: PlanQuery[] = [], tasks: ExecutiveTask[] = [], payments: ExecutivePayment[] = [];
    for (let i = 0; i < claims.length; i += 200) {
      const ids = claims.slice(i,i+200).map(c => c.id);
      const [qs, ts, ps] = await Promise.all([
        allowed['queries'] ? pages(o => sb.from("claim_queries").select("claim_id, category, due_at, status").eq("hospital_id",data.hospitalId).in("claim_id",ids).order("id").range(o,o+499)) : [],
        allowed['work_queue'] ? pages(o => sb.from("tasks").select("claim_id, title, status, task_type, due_at, profiles:assigned_to(full_name), tpa_spocs(name, designation, phone, email, escalation_level)").eq("hospital_id",data.hospitalId).in("claim_id",ids).order("id").range(o,o+499)) : [],
        allowed['settlements'] ? pages(o => sb.from("claim_payments").select("claim_id, amount, tds_amount, payment_date, bank_receipt_id").eq("hospital_id",data.hospitalId).in("claim_id",ids).order("id").range(o,o+499)) : [],
      ]);
      queries.push(...qs);
      tasks.push(...ts.map(t => ({ claim_id: t.claim_id, title: t.title, status: t.status, task_type: t.task_type, due_at: t.due_at, owner: t.profiles?.full_name ?? null, contact: allowed['payers'] ? t.tpa_spocs : null })));
      payments.push(...ps);
    }
    // Unallocated bank credit has no reliable claim/department/payer scope; include only in whole-hospital answers.
    const bankAvailable = Boolean(allowed['reconciliation'] && !payer && !department && !ref);
    const receipts: ExecutiveReceipt[] = bankAvailable ? await pages(o => sb.from("bank_receipts").select("id, amount, receipt_date, match_status").eq("hospital_id",data.hospitalId).in("match_status",["unmatched","partly_matched"]).gte("receipt_date",period.from).lte("receipt_date",period.to).order("id").range(o,o+499)) : [];
    const allocations: { bank_receipt_id: string | null; amount: number }[] = [];
    for (let i=0;i<receipts.length;i+=200) allocations.push(...await pages(o => sb.from("claim_payments").select("bank_receipt_id, amount").eq("hospital_id",data.hospitalId).in("bank_receipt_id",receipts.slice(i,i+200).map(r => r.id)).order("id").range(o,o+499)));
    const row: any = raw[0];
    const contactPayer = payer ?? (ref && row?.admissions?.tpa_id ? { col: "tpa_id" as const, id: row.admissions.tpa_id } : ref && row?.admissions?.insurer_id ? { col: "insurer_id" as const, id: row.admissions.insurer_id } : null);
    const contacts: PlanSpoc[] = allowed['payers'] && contactPayer ? await pages(o => sb.from("tpa_spocs").select("name, designation, phone, email, escalation_level").eq(contactPayer.col,contactPayer.id).eq("status","active").or(`hospital_id.is.null,hospital_id.eq.${data.hospitalId}`).order("id").range(o,o+499)) : [];
    const report = buildExecutiveReport({ claims, queries, tasks, payments, receipts, allocations, contacts, intent, period, now });
    if (!allowed['settlements']) report.insights = report.insights.filter(i => !["Recorded cash collections", "Equal-length preceding period"].includes(i.title));
    const evidenceGaps = [...report.gaps];
    if (!allowed['queries']) evidenceGaps.push("Payer queries are excluded because your role cannot view them; risk and query figures reflect limited evidence.");
    if (!allowed['work_queue']) evidenceGaps.push("Task ownership, deadlines and task risk signals are excluded because your role cannot view the work queue.");
    if (!allowed['settlements']) evidenceGaps.push("Payment-period figures are unavailable for your role; they must not be interpreted as zero collections.");
    if (!bankAvailable) evidenceGaps.push("Unallocated bank credits are unavailable for this scope or role; no zero-bank-balance conclusion is made.");
    return { kind: "executive" as const, title: ref ? `Claim ${claims[0]?.claim_code}` : [payer?.name, department?.name].filter(Boolean).join(" / ") || "Hospital briefing",
      hospital: hospital.data.name, intent, period, generatedAt, question: data.text, report: { ...report, gaps: evidenceGaps },
      availability: { collections: Boolean(allowed['settlements']), queries: Boolean(allowed['queries']), tasks: Boolean(allowed['work_queue']), bank: bankAvailable },
      speech: `${hospital.data.name}. ${report.speech}${evidenceGaps.length > report.gaps.length ? " Some evidence is restricted or unavailable for this scope; see the evidence limits." : ""}` };
  });
