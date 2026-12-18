import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ClipboardList, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader, StatCard } from "@/components/rcm/app-shell";
import { ContractChip, GradeBadge } from "@/components/rcm/payer-contracts";
import { MeetingLog } from "@/components/rcm/payer-meetings";
import { payersQuery, sessionQuery } from "@/lib/queries";
import { getPayerDossier } from "@/lib/payer-dossier.functions";
import { CLAIM_STATUS_LABEL, DENIAL_CATEGORIES, indianDate, inr } from "@/lib/rcm-definitions";

export const Route = createFileRoute("/_authenticated/payer-dossier")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(sessionQuery), context.queryClient.ensureQueryData(payersQuery)]); },
  head: () => ({ meta: [
    { title: "CXO Payer Negotiation Dossier — RCM Buddy" },
    { name: "description", content: "Hospital-specific payer meeting packs with settlement performance, recovery evidence and negotiation agendas." },
    { property: "og:title", content: "CXO Payer Negotiation Dossier — RCM Buddy" },
    { property: "og:description", content: "Evidence-based insurer and TPA leadership meeting dossiers." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  errorComponent: ({ error }) => <EmptyState title="Could not load payer dossiers" description={error instanceof Error ? error.message : "Please try again."} />,
  component: PayerDossier,
});
type Result = Awaited<ReturnType<typeof getPayerDossier>>;
const pct = (n: number | null) => n === null ? "—" : `${n.toFixed(1)}%`;

function PayerDossier() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { data: directory } = useSuspenseQuery(payersQuery);
  const [hospitalId, setHospitalId] = useState(session.hospitals.length === 1 ? session.hospitals[0]?.id ?? "" : "");
  const [payer, setPayer] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const run = useServerFn(getPayerDossier);
  const m = useMutation({ mutationFn: () => {
    const [kind, payerId] = payer.split(":");
    if ((kind !== "insurer" && kind !== "tpa") || !payerId) throw new Error("Choose a payer.");
    return run({ data: { hospitalId, payerId, kind, from, to } });
  } });
  const change = (set: (s: string) => void, value: string) => { set(value); m.reset(); };
  return <div className="payer-dossier">
    <div className="print:hidden">
      <PageHeader title="CXO Payer Negotiation Dossier" description="Settlement review · recovery priorities · commercial discussions" />
      <form className="mb-6 grid gap-3 border-y py-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_160px_160px_auto]" onSubmit={e => { e.preventDefault(); m.mutate(); }}>
        <div className="min-w-0"><label className="mb-1 block text-xs font-medium">Hospital</label><Select value={hospitalId} onValueChange={v => change(setHospitalId,v)} disabled={m.isPending}><SelectTrigger aria-label="Hospital" className="w-full"><SelectValue placeholder="Choose hospital" /></SelectTrigger><SelectContent>{session.hospitals.map(h => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="min-w-0"><label className="mb-1 block text-xs font-medium">TPA / Insurer</label><Select value={payer} onValueChange={v => change(setPayer,v)} disabled={m.isPending}><SelectTrigger aria-label="TPA or insurer" className="w-full"><SelectValue placeholder="Choose payer" /></SelectTrigger><SelectContent>{directory.tpas.map(p => <SelectItem key={p.id} value={`tpa:${p.id}`}>{p.name} · TPA</SelectItem>)}{directory.insurers.map(p => <SelectItem key={p.id} value={`insurer:${p.id}`}>{p.name} · Insurer</SelectItem>)}</SelectContent></Select></div>
        <div><label htmlFor="cohort-from" className="mb-1 block text-xs font-medium">Claim date from</label><Input id="cohort-from" type="date" required value={from} onChange={e => change(setFrom,e.target.value)} disabled={m.isPending} /></div>
        <div><label htmlFor="cohort-to" className="mb-1 block text-xs font-medium">Claim date to</label><Input id="cohort-to" type="date" required min={from} value={to} onChange={e => change(setTo,e.target.value)} disabled={m.isPending} /></div>
        <Button className="self-end" type="submit" disabled={!hospitalId || !payer || !from || !to || from > to || m.isPending}><ClipboardList className="h-4 w-4" />{m.isPending ? "Preparing…" : "Prepare dossier"}</Button>
      </form>
    </div>
    {m.error && <div role="alert"><EmptyState title="Dossier unavailable" description={m.error.message} /></div>}
    {!m.data && !m.error && <EmptyState title={m.isPending ? "Preparing your meeting pack…" : "No payer dossier selected"} />}
    {m.data && <Dossier r={m.data} />}
  </div>;
}

function Dossier({ r }: { r: Result }) {
  const d = r.report;
  return <article className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
      <div className="min-w-0"><p className="text-xs font-semibold uppercase text-primary">RCM Buddy / Leadership briefing</p><h2 className="mt-1 break-words text-2xl font-semibold">{r.payer.name}</h2><p className="mt-1 text-sm">{r.hospital.name} · {r.kind === "tpa" ? "TPA" : "Insurer"}</p><p className="mt-1 text-xs text-muted-foreground">Claim-date cohort: {indianDate(r.from)} – {indianDate(r.to)} · Prepared {indianDate(r.generatedAt)} · {d.count} accessible claims</p></div>
      <Button variant="outline" onClick={() => window.print()} className="print:hidden"><Printer className="h-4 w-4" /> Print / Save PDF</Button>
    </div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <GradeBadge score={r.score} />
      {r.score.graded
        ? <span className="text-muted-foreground">{r.score.label} · realised {pct(r.score.realisation)} · deducted {pct(r.score.deduction)} · {r.score.averageDays === null ? "no payment dates" : `paid in ${r.score.averageDays.toFixed(0)} days on average`} · {r.score.concluded} concluded claims</span>
        : <span className="text-muted-foreground">Not graded: only {r.score.concluded} concluded claims in this period (5 needed).</span>}
      <span className="flex items-center gap-2">Contract: {r.contract ? <><ContractChip watch={r.contract.watch} /><span className="text-muted-foreground">expires {indianDate(r.contract.expiry_date)}{r.contract.settlement_days ? ` · agreed settlement ${r.contract.settlement_days} days` : ""}</span></> : <span className="text-muted-foreground">not recorded</span>}</span>
    </div>
    <p className="-mt-3 text-xs text-muted-foreground">Grade = realisation 60%, deductions 25%, payment speed 15%, on claims the payer has finished deciding in this period. Cash plus TDS counts as realised; deductions include any patient share, so read the grade with the figures below.</p>
    {!d.count ? <EmptyState title="No claims in this hospital / payer / date cohort" /> : <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Approved outstanding" value={inr(d.outstanding)} hint={`${d.openCount} claims · approved less cash and TDS`} tone={d.outstanding > 0 ? "risk" : "default"} />
        <StatCard label="Cash realisation / billed" value={pct(d.cashRealisation)} hint={`${inr(d.totals.cash)} cash / ${inr(d.totals.claimed)} billed`} />
        <StatCard label="Completed settlement TAT" value={d.averageTat === null ? "—" : `${d.averageTat.toFixed(1)} days`} hint={`${d.tatSample} fully paid claims with submission & payment dates`} />
        <StatCard label="Current denied share" value={pct(d.denialShare)} hint={`${d.deniedCount} currently denied / ${d.submittedCount} non-draft claims`} />
      </div>
      <p className="text-xs text-muted-foreground">Approved: {inr(d.totals.approved)} · TDS recorded separately: {inr(d.totals.tds)}. Cash is the current recorded receipt total for this cohort, not receipts during the selected dates. Outstanding is not a recovery forecast; the denial share is not a prediction.</p>
      {d.balanceConflictCount > 0 && <p className="border-l-2 border-warning pl-3 text-sm text-warning-foreground">Balance check required: {d.balanceConflictCount} settled / closed claims show {inr(d.conflictAmount)} outstanding. Validate internally before chasing the payer.</p>}
      <section><h3 className="mb-3 text-base font-semibold">01 / Meeting agenda & negotiation asks</h3><ol className="divide-y border-y">{d.agenda.map((a,i) => <li key={a.title} className="grid gap-2 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]"><div><p className="text-sm font-semibold">{i+1}. {a.title}</p><p className="mt-1 text-sm text-muted-foreground">{a.evidence}</p></div><p className="text-sm"><span className="font-medium text-primary">Meeting ask: </span>{a.ask}</p></li>)}</ol></section>
      <section><h3 className="mb-3 text-base font-semibold">02 / Receivables ageing</h3><div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">{d.aging.map(a => <div key={a.label} className="border-l-2 border-primary pl-3"><p className="text-xs text-muted-foreground">{a.label} days</p><p className="tnum text-lg font-semibold">{inr(a.amount)}</p><p className="text-xs text-muted-foreground">{a.count} claims</p></div>)}<div className="border-l-2 border-warning pl-3"><p className="text-xs text-muted-foreground">Submission date missing</p><p className="tnum text-lg font-semibold">{inr(d.unknownAge)}</p></div></div></section>
      <section><h3 className="mb-3 text-base font-semibold">03 / Recorded denial & deduction patterns</h3>{!r.deductionsAvailable ? <p className="text-sm text-muted-foreground">Deduction evidence is unavailable for your role; no deduction conclusions are included.</p> : !d.reasons.length ? <p className="text-sm text-muted-foreground">No recovery records in this cohort. This does not establish that no deductions occurred.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Category</th><th>Records</th><th>Recorded</th><th>Recovered</th><th>Unresolved on open records</th></tr></thead><tbody>{d.reasons.map(g => <tr key={g.category} className="border-t"><td className="py-2">{DENIAL_CATEGORIES[g.category] ?? g.category}</td><td>{g.count}</td><td>{inr(g.amount)}</td><td>{inr(g.recovered)}</td><td>{inr(g.unresolved)}</td></tr>)}</tbody></table></div>}<p className="mt-2 text-xs text-muted-foreground">Recovery case amounts are separate from approved outstanding; do not add these totals together.</p></section>
      <section><h3 className="mb-3 text-base font-semibold">04 / Monthly claim cohorts</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Claim month</th><th>Claims</th><th>Billed</th><th>Cash to date</th><th>Approved outstanding</th></tr></thead><tbody>{d.months.map(row => <tr key={row.month} className="border-t"><td className="py-2 font-mono">{row.month}</td><td>{row.claims}</td><td>{inr(row.claimed)}</td><td>{inr(row.cash)}</td><td>{inr(row.outstanding)}</td></tr>)}</tbody></table></div></section>
      <section><h3 className="mb-3 text-base font-semibold">05 / Priority claim annexure</h3><p className="mb-2 text-xs text-muted-foreground">{d.topClaims.length} largest approved balances of {d.openCount} outstanding claims. Patient names are excluded from this meeting pack.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Claim</th><th>Status</th><th>Days since submission</th><th>Outstanding</th></tr></thead><tbody>{d.topClaims.map(c => <tr key={c.id} className="border-t"><td className="py-2 font-mono text-xs"><Link to="/claims/$claimId" params={{ claimId:c.id }} className="text-primary hover:underline">{c.claim_code}</Link></td><td>{CLAIM_STATUS_LABEL[c.status] ?? c.status}</td><td>{c.age ?? "Unknown"}</td><td>{inr(c.outstanding)}</td></tr>)}</tbody></table></div></section>
    </>}
    <section><h3 className="mb-3 text-base font-semibold">Payer meeting contacts</h3>{r.contacts.length ? <ul className="divide-y border-y">{r.contacts.map(c => <li key={c.id} className="break-words py-2 text-sm"><span className="font-medium">L{c.escalation_level} · {c.name}</span>{c.designation ? ` · ${c.designation}` : ""}<p className="text-muted-foreground">{c.email ?? "No email"} · {c.phone ?? "No phone"}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">No active payer contact recorded for this hospital.</p>}</section>
    <MeetingLog hospitalId={r.hospital.id} kind={r.kind} payerId={r.payer.id} />
    <section className="border-t pt-4"><h3 className="mb-2 text-sm font-semibold">Evidence gaps & meeting preparation</h3><ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground"><li>{d.missingSubmission} claims lack a recorded submission date; ageing and settlement TAT exclude missing dates.</li><li>Configured payer target: {r.payer.target_payment_days === null ? "not set" : `${r.payer.target_payment_days} days`}. This is not proof of a contractual deadline.</li><li>Tariff schedules, service profitability, historical status transitions and bank verification are not analysed in this pack.</li><li>Agree a named owner, due date, evidence required and next review date for every meeting commitment.</li></ul>{r.payer.relationship_notes && <div className="mt-3"><h4 className="text-xs font-medium">Recorded relationship notes</h4><p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.payer.relationship_notes}</p></div>}</section>
    <footer className="border-t pt-3 text-xs text-muted-foreground">Confidential · {r.hospital.name} · Leadership review only · Figures reflect accessible records at preparation time.</footer>
  </article>;
}