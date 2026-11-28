import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/rcm/app-shell";
import { Button } from "@/components/ui/button";
import { listEmailReview, reviewEmailEvent } from "@/lib/email-review.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/email-review")({
  head: () => ({
    meta: [
      { title: "Email Review — RCM Buddy" },
      { name: "description", content: "Review incoming payer emails matched to claims by exact claim number." },
      { property: "og:title", content: "Email Review — RCM Buddy" },
      { property: "og:description", content: "Staff-confirmed review of incoming payer emails." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EmailReview,
});

function EmailReview() {
  const [status, setStatus] = useState<"pending" | "confirmed" | "rejected">("pending");
  const { data, isFetching, error } = useQuery({ queryKey: ["email-review", status], queryFn: () => listEmailReview({ data: { status } }) });
  const review = useServerFn(reviewEmailEvent);
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  async function decide(id: string, decision: "confirmed" | "rejected") {
    setBusy(id);
    try { await review({ data: { id, decision } }); toast.success(decision === "confirmed" ? "Confirmed — claim not changed automatically." : "Rejected."); await qc.invalidateQueries({ queryKey: ["email-review"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Review failed."); } finally { setBusy(null); }
  }
  return <div>
    <PageHeader title="Email Review" description="Emails from your hospital's connected mailbox, matched to claims only by an exact claim number. Confirming records your check; claim updates from email are a later phase." />
    <div className="mb-3 flex flex-wrap gap-1">
      {(["pending", "confirmed", "rejected"] as const).map((s) => <button key={s} onClick={() => setStatus(s)} className={cn("rounded-md border px-2.5 py-1 text-[12px] capitalize", status === s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted")}>{s === "pending" ? "To review" : s}</button>)}
      <span className="ml-2 self-center text-[12px] text-muted-foreground">{isFetching ? "Loading…" : `${data?.length ?? 0} emails`}</span>
    </div>
    {error ? <EmptyState title="Could not load emails" description={(error as Error).message} /> :
      !data?.length ? <EmptyState title="Nothing here" description="A hospital administrator can press “Check for new emails” under Hospitals → Connect email." /> :
      <ul className="space-y-3">{data.map((r) => <li key={r.id} className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><p className="font-medium">{r.inbound_emails?.subject || "(no subject)"}</p><p className="text-xs text-muted-foreground">{r.inbound_emails?.sender_name ?? r.inbound_emails?.sender_email} · {r.hospitals?.name} · {r.inbound_emails ? new Date(r.inbound_emails.received_at).toLocaleString("en-IN") : ""}</p></div>
          {r.claim_id ? <Link to="/claims/$claimId" params={{ claimId: r.claim_id }} className="tnum text-sm text-primary hover:underline">{r.claim_code ?? "Open claim"}</Link> : <span className="text-xs text-muted-foreground">No claim matched</span>}
        </div>
        <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm text-muted-foreground">{r.inbound_emails?.body_text}</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{r.evidence_text}</span>
          {status === "pending" ? <div className="flex gap-2">
            <Button size="sm" disabled={!r.claim_id || busy !== null} onClick={() => void decide(r.id, "confirmed")}>Confirm match</Button>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void decide(r.id, "rejected")}>Reject</Button>
          </div> : <span className="text-xs text-muted-foreground">Reviewed {r.reviewed_at ? new Date(r.reviewed_at).toLocaleString("en-IN") : ""}</span>}
        </div>
      </li>)}</ul>}
  </div>;
}