import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardCopy, Download, ShieldCheck, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { addClaimNote } from "@/lib/claims.functions";
import { DENIAL_CATEGORIES, inr, indianDate } from "@/lib/rcm-definitions";
import { assessClaim, appealStrategy, type AdvisorClaim, type AdvisorQuery, type AdvisorTask, type AdvisorFollowup, type AdvisorHistory } from "@/lib/claim-advisor-domain";
import { errMsg } from "./claims-ui";

type Props = { claim: AdvisorClaim & { id: string }; queries: AdvisorQuery[]; tasks: AdvisorTask[]; followups: AdvisorFollowup[]; history: AdvisorHistory[]; payer: string };

export function ClaimAdvisor({ claim, queries, tasks, followups, history, payer }: Props) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); }, []);
  const latestDenial = [...history].reverse().find(h => ["denied", "partially_rejected"].includes(h.to_status));
  const [category, setCategory] = useState(queries.find(q => q.status === "open")?.category ?? "other");
  const [reason, setReason] = useState(latestDenial?.note ?? claim.insurer_comments ?? "");
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveNote = useServerFn(addClaimNote);
  const qc = useQueryClient();
  const strategy = appealStrategy(claim, category, reason, payer);
  const report = now === null ? null : assessClaim(claim, queries, tasks, followups, now);

  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await saveNote({ data: { claimId: claim.id, body: `Recovery advisor draft — staff review required\n\n${draft}` } });
      await qc.invalidateQueries({ queryKey: ["claim", claim.id] });
      toast.success("Draft saved to claim timeline; nothing sent to payer.");
    } catch (e) { toast.error(errMsg(e)); }
    finally { setSaving(false); }
  }
  function download() {
    if (!draft) return;
    const url = URL.createObjectURL(new Blob([draft], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `${claim.claim_code}-appeal-draft.txt`; link.click();
    URL.revokeObjectURL(url);
  }

  return <section aria-label="Recovery advisor" className="mb-6 border-y border-border py-5">
    <div className="mb-4 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary" /><h2 className="text-base font-semibold">Recovery advisor</h2><span className="ml-auto text-[11px] text-muted-foreground">Rules-based assessment</span></div>
    {report ? <>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><p className="text-[12px] text-muted-foreground">Denial / processing risk index</p><p className={`mt-1 text-lg font-semibold ${report.score >= 50 ? "text-risk" : report.score >= 20 ? "text-warning-foreground" : "text-foreground"}`}>{report.score}<span className="text-sm text-muted-foreground"> / 100</span> · {report.band}</p><p className="mt-1 text-[11px] text-muted-foreground">Not a probability of denial; low scores do not guarantee payment.</p></div>
        <div><p className="text-[12px] text-muted-foreground">Chase priority</p><p className="mt-1 text-lg font-semibold">{report.priority}</p><p className="mt-1 text-[12px] text-muted-foreground">{report.urgentQueries.length} urgent queries · {report.urgentTasks.length} urgent tasks</p></div>
        <div><p className="text-[12px] text-muted-foreground">Approved receivable outstanding</p><p className="tnum mt-1 text-lg font-semibold">{inr(report.outstanding)}</p><p className="mt-1 text-[11px] text-muted-foreground">Approved − received − TDS; not an estimate of recoverable denial value.</p></div>
      </div>
      <div className="mt-4 border-l-2 border-primary pl-3"><p className="text-[11px] font-semibold uppercase text-primary">Recommended next move</p><p className="mt-1 text-sm">{report.nextMove}</p></div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div><h3 className="mb-2 text-sm font-semibold">Why this claim needs attention</h3>
          {report.signals.length ? <ul className="space-y-3">{report.signals.map(s => <li key={s.key} className="border-b border-border pb-2 text-[13px]"><div className="flex gap-3"><span className="flex-1">{s.evidence}</span><span className="tnum shrink-0 text-risk">+{s.points}</span></div><p className="mt-1 text-muted-foreground">{s.action}</p></li>)}</ul> : <p className="text-[13px] text-muted-foreground">No risk signals observed in the available records.</p>}
          {report.urgentTasks.length ? <p className="mt-3 text-[12px] text-muted-foreground">Task due dates: {report.urgentTasks.map(t => `${t.title} (${indianDate(t.due_at)})`).join("; ")}. Task dates are not verified contractual appeal deadlines.</p> : null}
        </div>
        <div><h3 className="mb-2 text-sm font-semibold">Evidence limits</h3><ul className="list-disc space-y-1 pl-4 text-[13px] text-muted-foreground">{report.missing.map(s => <li key={s}>{s}</li>)}</ul><p className="mt-3 text-[12px] text-muted-foreground">Verify the actual appeal deadline in the denial letter or agreement. No regulatory breach or recovery success is inferred.</p></div>
      </div>
    </> : <p className="text-sm text-muted-foreground">Assessing claim records…</p>}
    <div className="mt-6 border-t border-border pt-4">
      <h3 className="mb-3 text-sm font-semibold">Appeal & clarification strategy</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3"><div><Label htmlFor="advisor-category">Issue category · staff assessment</Label><Select value={category} onValueChange={setCategory}><SelectTrigger id="advisor-category" className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(DENIAL_CATEGORIES).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div>
          <div><Label htmlFor="advisor-reason">Payer reason / disputed issue</Label><Textarea id="advisor-reason" className="mt-1" value={reason} onChange={e => setReason(e.target.value)} placeholder="Written reason not recorded" /></div>
          <Button variant="outline" onClick={() => setDraft(strategy.draft)}>Generate review draft</Button>
        </div>
        <div><h4 className="text-[13px] font-semibold">Evidence to assemble</h4><ul className="mt-2 list-disc space-y-1 pl-4 text-[13px] text-muted-foreground">{strategy.evidence.map(s => <li key={s}>{s}</li>)}</ul><h4 className="mt-3 text-[13px] font-semibold">Discussion points</h4><ul className="mt-2 list-disc space-y-1 pl-4 text-[13px] text-muted-foreground">{strategy.arguments.map(s => <li key={s}>{s}</li>)}</ul></div>
      </div>
      {draft !== null ? <div className="mt-4"><Label htmlFor="advisor-draft">Editable draft · verify facts and attachments before sending</Label><Textarea id="advisor-draft" value={draft} onChange={e => setDraft(e.target.value)} className="mt-2 min-h-72 text-[13px]" />
        <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" disabled={saving || !draft.trim()} onClick={save}><Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Save to timeline"}</Button><Button size="sm" variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(draft); toast.success("Draft copied"); } catch { toast.error("Copy unavailable; use Download draft."); } }}><ClipboardCopy className="mr-2 h-4 w-4" />Copy</Button><Button size="sm" variant="outline" onClick={download}><Download className="mr-2 h-4 w-4" />Download draft</Button></div>
        <p className="mt-2 text-[11px] text-muted-foreground">Saving adds a staff note only. Claim status and money remain unchanged; no email is sent.</p>
      </div> : null}
    </div>
  </section>;
}