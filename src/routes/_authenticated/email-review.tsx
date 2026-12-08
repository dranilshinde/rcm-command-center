import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/rcm/app-shell";
import { Button } from "@/components/ui/button";
import { applyEmailEvent, attachmentLink, listEmailReview, reviewEmailEvent } from "@/lib/email-review.functions";
import { CLAIM_STATUS_LABEL } from "@/lib/rcm-definitions";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Paperclip } from "lucide-react";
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
  return <div>
    <PageHeader title="Email Review" description="Payer emails and attachments from your hospital's chosen mailbox folders, matched to claims only by an exact claim number. Nothing changes on a claim until a staff member applies it here." />
    <div className="mb-3 flex flex-wrap gap-1">
      {(["pending", "confirmed", "rejected"] as const).map((s) => <button key={s} onClick={() => setStatus(s)} className={cn("rounded-md border px-2.5 py-1 text-[12px] capitalize", status === s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted")}>{s === "pending" ? "To review" : s === "confirmed" ? "Applied / confirmed" : s}</button>)}
      <span className="ml-2 self-center text-[12px] text-muted-foreground">{isFetching ? "Loading…" : `${data?.length ?? 0} emails`}</span>
    </div>
    {error ? <EmptyState title="Could not load emails" description={(error as Error).message} /> :
      !data?.length ? <EmptyState title="Nothing here" description="A hospital administrator can choose folders and turn on hourly checking under Hospitals → Email connections." /> :
      <ul className="space-y-3">{data.map((r) => <ReviewCard key={r.id} row={r} pending={status === "pending"} />)}</ul>}
  </div>;
}

type Row = Awaited<ReturnType<typeof listEmailReview>>[number];
const EVENT_LABEL: Record<string, string> = { query: "Payer query", approval: "Approval", denial: "Denial", settlement: "Payment / settlement", acknowledgement: "Acknowledgement", other: "Other" };
const STATUS_OPTIONS = ["", "under_processing", "query", "approved", "partially_rejected", "denied"] as const;

function ReviewCard({ row: r, pending }: { row: Row; pending: boolean }) {
  const qc = useQueryClient();
  const review = useServerFn(reviewEmailEvent);
  const apply = useServerFn(applyEmailEvent);
  const link = useServerFn(attachmentLink);
  const p = r.proposed_changes;
  const [st, setSt] = useState<string>(p.status ?? "");
  const [amt, setAmt] = useState<string>(p.approved_amount != null ? String(p.approved_amount) : "");
  const [q, setQ] = useState<string>(p.query_text ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const settled = r.claim && ["settled", "closed", "short_paid"].includes(r.claim.status);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try { await fn(); toast.success(ok); await qc.invalidateQueries({ queryKey: ["email-review"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Action failed."); } finally { setBusy(false); }
  }
  function applyNow() {
    const changes: Record<string, unknown> = {};
    if (st) changes["status"] = st;
    if (amt.trim()) { const n = Number(amt.replace(/,/g, "")); if (!Number.isFinite(n)) { toast.error("Enter a valid approved amount."); return; } changes["approved_amount"] = n; }
    if (q.trim()) { changes["query_text"] = q.trim(); if (p.query_due_at) changes["query_due_at"] = p.query_due_at; }
    void run(() => apply({ data: { id: r.id, changes, note } }), "Applied to the claim and recorded on its timeline.");
  }
  async function open(path: string) {
    try { const { url } = await link({ data: { path } }); window.open(url, "_blank", "noopener"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not open attachment."); }
  }

  return <li className="rounded-lg border border-border bg-card p-4">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{EVENT_LABEL[r.event_type] ?? r.event_type}</Badge><span className={cn("text-[11px] uppercase tracking-wide", r.confidence === "high" ? "text-positive" : "text-muted-foreground")}>{r.confidence} confidence</span>{r.parser_version?.startsWith("ai") ? <Badge variant="secondary">AI suggestion · check before applying</Badge> : null}</div>
        <p className="mt-1 truncate font-medium">{r.inbound_emails?.subject || "(no subject)"}</p>
        <p className="text-xs text-muted-foreground">{r.inbound_emails?.sender_name ?? r.inbound_emails?.sender_email} · {r.hospitals?.name}{r.inbound_emails?.folder_name ? ` · ${r.inbound_emails.folder_name}` : ""} · {r.inbound_emails ? new Date(r.inbound_emails.received_at).toLocaleString("en-IN") : ""}</p>
      </div>
      {r.claim_id ? <Link to="/claims/$claimId" params={{ claimId: r.claim_id }} className="tnum shrink-0 text-sm text-primary hover:underline">{r.claim?.claim_code ?? "Open claim"}</Link> : <span className="shrink-0 text-xs text-muted-foreground">No claim matched</span>}
    </div>
    <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm text-muted-foreground">{r.inbound_emails?.body_text}</p>
    {r.attachments.length ? <div className="mt-2 flex flex-wrap gap-2">{r.attachments.map((a) => <button key={a.id} onClick={() => void open(a.storage_path)} className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-xs hover:bg-muted"><Paperclip className="size-3" />{a.file_name}<span className="text-muted-foreground">· {a.extraction_status === "extracted" ? "text read" : a.extraction_status === "no_text" ? "scanned, not read" : a.extraction_status}</span></button>)}</div> : null}
    <p className="mt-2 text-xs text-muted-foreground">{r.evidence_text}</p>

    {pending && r.claim ? <div className="mt-3 space-y-3 border-t border-border pt-3">
      <p className="text-xs font-medium">Proposed claim update — check against the email, edit if needed, then apply</p>
      {settled ? <p className="text-xs text-warning-foreground">This claim is {CLAIM_STATUS_LABEL[r.claim.status] ?? r.claim.status}; status cannot change from email. You can still record the email on its timeline.</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs">New status <span className="text-muted-foreground">(now {CLAIM_STATUS_LABEL[r.claim.status] ?? r.claim.status})</span>
          <select value={st} disabled={!!settled} onChange={(e) => setSt(e.target.value)} className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-sm">{STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s ? CLAIM_STATUS_LABEL[s] ?? s : "No change"}</option>)}</select></label>
        <label className="text-xs">Approved amount ₹ <span className="text-muted-foreground">(now {inr(r.claim.approved_amount)})</span>
          <Input value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="No change" className="mt-1 h-8" inputMode="decimal" /></label>
        <label className="text-xs sm:col-span-3">New payer query <span className="text-muted-foreground">{p.query_due_at ? `(reply due ${new Date(p.query_due_at).toLocaleDateString("en-IN")})` : ""}</span>
          <Textarea value={q} onChange={(e) => setQ(e.target.value)} rows={2} placeholder="No query" className="mt-1 text-sm" /></label>
        <label className="text-xs sm:col-span-3">Reviewer note (optional)<Input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 h-8" maxLength={1000} /></label>
      </div>
      {r.event_type === "settlement" ? <p className="text-xs text-muted-foreground">Payment emails never post money. Use Bank &amp; Reconciliation to record the receipt.</p> : null}
      {r.attachments.filter((a) => a.annexure).map((a) => <div key={`ax-${a.id}`} className="rounded border border-border p-2 text-xs">
        <span className="font-medium">{a.file_name}</span>: {a.annexure!.rows} claim rows, paid ₹{a.annexure!.total.toLocaleString("en-IN")}.{" "}
        <Button size="sm" variant="outline" className="ml-1 h-6" onClick={() => void navigator.clipboard.writeText(a.annexure!.text).then(() => toast.success("Copied. On Bank & Reconciliation, open Split on the matching bank credit and paste."))}>Copy for bulk split</Button>{" "}
        <Link to="/reconciliation" className="underline">Open Bank &amp; Reconciliation</Link>
      </div>)}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={applyNow}>Apply to claim</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => review({ data: { id: r.id, decision: "confirmed", note } }), "Match confirmed — claim not changed.")}>Confirm match only</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => review({ data: { id: r.id, decision: "rejected", note } }), "Rejected.")}>Reject</Button>
      </div>
    </div> : pending ? <div className="mt-3 flex justify-end"><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => review({ data: { id: r.id, decision: "rejected" } }), "Rejected.")}>Reject</Button></div>
    : <p className="mt-2 text-xs text-muted-foreground">Reviewed {r.reviewed_at ? new Date(r.reviewed_at).toLocaleString("en-IN") : ""}{r.applied_at ? ` · applied: ${describeApplied(r.applied_changes)}` : r.review_status === "confirmed" ? " · match confirmed, claim not changed" : ""}{r.review_note ? ` · note: ${r.review_note}` : ""}</p>}
  </li>;
}

function inr(n: number) { return `₹${Number(n).toLocaleString("en-IN")}`; }
function describeApplied(a: Row["applied_changes"]) {
  if (!a || !Object.keys(a).length) return "timeline note only";
  const parts: string[] = [];
  const s = a.status; if (s) parts.push(`status ${CLAIM_STATUS_LABEL[s.from] ?? s.from} → ${CLAIM_STATUS_LABEL[s.to] ?? s.to}`);
  const m = a.approved_amount; if (m) parts.push(`approved ${inr(m.from)} → ${inr(m.to)}`);
  if (a.query) parts.push("query added");
  return parts.join(", ");
}
