import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { EmptyState, PageHeader, StatCard } from "@/components/rcm/app-shell";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getTimelyFiling } from "@/lib/timely-filing.functions";
import { sessionQuery } from "@/lib/queries";
import { inr } from "@/lib/rcm-definitions";
export const Route = createFileRoute("/_authenticated/timely-filing")({
  head: () => ({ meta: [
    { title: "Timely Filing Countdown — RCM Buddy" },
    { name: "description", content: "Discharge-based submission targets, urgent claims and missing date evidence." },
    { property: "og:title", content: "Timely Filing Countdown — RCM Buddy" },
    { property: "og:description", content: "Prioritise unsubmitted claims against configured hospital and payer targets." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: TimelyFiling,
});
function TimelyFiling() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const [hospitalId, setHospitalId] = useState(session.hospitals[0]?.id ?? "");
  const read = useServerFn(getTimelyFiling);
  const { data, error, isFetching, refetch } = useQuery({ queryKey: ["timely-filing", hospitalId], queryFn: () => read({ data: { hospitalId } }), enabled: !!hospitalId });
  const items = data?.items ?? [];
  const urgent = items.filter((r) => ["overdue", "critical"].includes(r.filing.state));
  return <div>
    <PageHeader title="Timely Filing Countdown" description="Unsubmitted claims ordered by discharge-based submission target, earliest first." />
    <div className="mb-4 grid gap-2 sm:flex">
      <Select value={hospitalId} onValueChange={setHospitalId}><SelectTrigger className="sm:w-80" aria-label="Hospital"><SelectValue placeholder="Choose hospital" /></SelectTrigger><SelectContent>{session.hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent></Select>
      <Button variant="outline" disabled={!hospitalId || isFetching} onClick={() => refetch()}>{isFetching ? "Refreshing…" : "Refresh countdowns"}</Button>
      <Button variant="outline" asChild><Link to="/sla-rules">Configure submission targets</Link></Button>
    </div>
    <p className="mb-4 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">These are operational SLA targets, not verified contractual filing limits or a prediction of rejection. Date-only discharges count from midnight India time, including weekends. Missing dates are never replaced by claim dates. Discharges without a claim remain in Discharge Handover.</p>
    {error ? <EmptyState title="Countdown unavailable" description={error instanceof Error ? error.message : "Please refresh."} /> : !hospitalId ? <EmptyState title="No hospital available" /> : !data ? <EmptyState title="Preparing submission countdowns…" /> : <>
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Overdue" value={String(items.filter((r) => r.filing.state === "overdue").length)} tone="risk" />
        <StatCard label="Within 48 hours" value={String(items.filter((r) => r.filing.state === "critical").length)} />
        <StatCard label="Urgent billed value" value={inr(urgent.reduce((sum, r) => sum + Number(r.claimed_amount), 0))} hint="Not outstanding or expected loss" />
        <StatCard label="Missing / invalid dates" value={String(items.filter((r) => r.filing.state === "unknown").length)} />
      </div>
      <p className="mb-3 text-xs text-muted-foreground">{data.hospital} · {items.length} unsubmitted claims · checked {new Date(data.generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
      {!items.length ? <EmptyState title="No claims awaiting submission" /> : <div className="space-y-3">{items.map((r) => <section key={r.id} className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <div className="min-w-0"><Link className="font-semibold text-primary" to="/claims/$claimId" params={{ claimId: r.id }}>{r.claim_code}</Link><p className="break-words text-sm text-muted-foreground">{r.admissions?.tpas?.name ?? r.admissions?.insurers?.name ?? "Payer not recorded"} · {r.status}</p></div>
          <span className={`text-sm font-semibold ${["overdue", "critical"].includes(r.filing.state) ? "text-risk" : r.filing.state === "approaching" ? "text-warning" : "text-muted-foreground"}`}>{r.filing.label}</span>
        </div>
        <p className="mt-2 text-sm">Billed {inr(Number(r.claimed_amount))} · Discharge {r.admissions?.discharge_date ?? "not recorded"}</p>
        <p className="mt-1 text-xs text-muted-foreground">{r.filing.deadline ? `Target ${new Date(r.filing.deadline).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · ${r.targetHours} elapsed hours after discharge` : "Record a valid discharge date to calculate the target."}</p>
        <Button className="mt-3 min-h-11" size="sm" variant="outline" asChild><Link to="/field-submission" search={{ claimId: r.id }}>Submit with proof</Link></Button>
      </section>)}</div>}
    </>}
  </div>;
}
