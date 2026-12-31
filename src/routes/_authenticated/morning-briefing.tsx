import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Copy, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader, StatCard } from "@/components/rcm/app-shell";
import { SkeletonContainer } from "@/components/rcm/skeletons/skeleton-container";
import { MorningBriefingSkeleton } from "@/components/rcm/skeletons/morning-briefing-skeleton";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DIGEST_RULES, digestHtml, digestSubject, digestText, type DigestSection } from "@/lib/daily-digest";
import { getDailyDigest } from "@/lib/daily-digest.functions";
import { sessionQuery } from "@/lib/queries";
import { indianDate, inr } from "@/lib/rcm-definitions";

const digestQuery = (hospitalId: string) => queryOptions({ queryKey: ["daily-digest", hospitalId], queryFn: () => getDailyDigest({ data: { hospitalId } }), enabled: Boolean(hospitalId) });

export const Route = createFileRoute("/_authenticated/morning-briefing")({
  head: () => ({
    meta: [
      { title: "Morning Briefing — RCM Buddy" },
      { name: "description", content: "Daily briefing of red-alert claims, broken payment promises, query replies and follow-ups due today." },
      { property: "og:title", content: "Morning Briefing — RCM Buddy" },
      { property: "og:description", content: "What the claims team must act on today, in one page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MorningBriefing,
});

function MorningBriefing() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const hospitals = session.hospitals as { id: string; name: string }[];
  const [hospitalId, setHospitalId] = useState(hospitals[0]?.id ?? "");
  const { data, error, isFetching, refetch } = useQuery(digestQuery(hospitalId));

  const copyEmail = async () => {
    if (!data) return;
    const html = digestHtml(data.digest, data.hospital, (id) => `${window.location.origin}/claims/${id}`);
    const text = digestText(data.digest, data.hospital);
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
      toast.success("Briefing copied. Paste it into a new email.");
    } catch {
      try { await navigator.clipboard.writeText(text); toast.success("Briefing copied as plain text."); }
      catch { toast.error("Your browser blocked copying. Use Print instead."); }
    }
  };

  return (
    <div>
      <div className="print:hidden">
        <PageHeader title="Morning Briefing" description="What needs action today: old and high-value claims, repeat payer queries, broken payment promises, query replies and follow-ups due, and claims not yet submitted." />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Select value={hospitalId} onValueChange={setHospitalId}>
            <SelectTrigger className="h-9 w-auto min-w-56" aria-label="Hospital"><SelectValue placeholder="Choose hospital" /></SelectTrigger>
            <SelectContent>{hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={!hospitalId || isFetching}><RefreshCw className="h-4 w-4" /> {isFetching ? "Refreshing…" : "Refresh"}</Button>
          <Button variant="outline" size="sm" asChild><Link to="/timely-filing">Submission countdowns</Link></Button>
          <Button variant="outline" size="sm" onClick={copyEmail} disabled={!data}><Copy className="h-4 w-4" /> Copy as email</Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!data}><Printer className="h-4 w-4" /> Print / Save PDF</Button>
        </div>
      </div>
      {!hospitalId && <EmptyState title="No hospital available" description="Your account is not linked to a hospital yet." />}
      {error && <div role="alert"><EmptyState title="Briefing unavailable" description={error instanceof Error ? error.message : "Please try again."} /></div>}
      {hospitalId && !error && <SkeletonContainer loading={!data} label="Preparing today's briefing" skeleton={<MorningBriefingSkeleton hospital={hospitals.find((h) => h.id === hospitalId)?.name ?? ""} />}>{data && (
        <article className="space-y-6">
          <div className="border-b pb-3">
            <p className="text-xs font-semibold uppercase text-primary">RCM Buddy / Morning briefing</p>
            <h2 className="mt-1 break-words text-xl font-semibold">{data.hospital}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{indianDate(data.digest.date)} · prepared {new Date(data.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · email subject: {digestSubject(data.digest, data.hospital)}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Approved, still unpaid" value={inr(data.digest.kpis.liveOutstanding)} hint="Approved less cash, TDS and adjustments; all dates" tone={data.digest.kpis.liveOutstanding > 0 ? "risk" : "default"} />
            <StatCard label="Billed, awaiting decision" value={inr(data.digest.kpis.awaitingDecision)} hint="With the payer, no approval recorded yet" />
            <StatCard label="Open claims with payers" value={String(data.digest.kpis.openClaims)} hint="Submitted and not fully paid" />
          </div>
          {data.contracts.length > 0 && (
            <div className="break-inside-avoid border-l-2 border-risk pl-3 text-sm">
              <p className="font-semibold">Payer contracts needing action · {data.contracts.length}</p>
              <ul className="mt-1 space-y-0.5">{data.contracts.map((c) => <li key={c.id}>{c.payer} — {c.label}</li>)}</ul>
              <Link to="/payers" className="mt-1 inline-block text-xs text-primary hover:underline print:hidden">Open contracts</Link>
            </div>
          )}
          {data.digest.sections.map((s) => <Section key={s.key} s={s} />)}
          <p className="text-xs text-muted-foreground">Red alert means pending more than {DIGEST_RULES.agedDays} days, or {inr(DIGEST_RULES.highValue)} or more pending over {DIGEST_RULES.highValueDays} days. Patient names and clinical details are left out so the briefing is safe to forward.</p>
        </article>
      )}</SkeletonContainer>}
    </div>
  );
}

function Section({ s }: { s: DigestSection }) {
  const th = "px-2 py-1.5 text-left text-xs font-medium text-muted-foreground";
  const td = "px-2 py-1.5 align-top";
  return (
    <section className="break-inside-avoid">
      <h3 className="text-base font-semibold">{s.title} <span className="font-normal text-muted-foreground">· {s.count} claim{s.count === 1 ? "" : "s"}{s.count ? ` · ${inr(s.amount)}` : ""}</span></h3>
      <p className="mb-2 text-xs text-muted-foreground">{s.hint}</p>
      {s.count === 0 ? <p className="border-l-2 border-positive pl-3 text-sm">Nothing pending here.</p> : (
        <div className="overflow-x-auto rounded-md border print:overflow-visible">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b bg-muted/50"><tr><th className={th}>Claim</th><th className={th}>Payer</th><th className={th}>Status</th><th className={`${th} text-right`}>Amount</th><th className={th}>Why it is here</th></tr></thead>
            <tbody className="divide-y">
              {s.rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}><Link to="/claims/$claimId" params={{ claimId: r.id }} className="tnum text-primary hover:underline">{r.claim_code}</Link></td>
                  <td className={td}>{r.payer}</td>
                  <td className={td}>{r.status}</td>
                  <td className={`${td} tnum text-right`}>{inr(r.amount)}</td>
                  <td className={td}>{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.count > s.rows.length && <p className="mt-1 text-xs text-muted-foreground">Showing the top {s.rows.length} of {s.count}.</p>}
    </section>
  );
}
