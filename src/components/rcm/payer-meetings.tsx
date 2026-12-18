import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { errMsg } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { listPayerMeetings, savePayerMeeting, setCommitmentStatus } from "@/lib/payer-governance.functions";
import { MEETING_TYPES, commitmentOverdue } from "@/lib/payer-governance";
import { indianDate, inr } from "@/lib/rcm-definitions";

type Payer = { hospitalId: string; kind: "tpa" | "insurer"; payerId: string };
const STATUS_LABEL: Record<string, string> = { pending: "Pending", fulfilled: "Kept", broken: "Broken" };
const STATUS_TONE: Record<string, string> = {
  pending: "border-border bg-muted text-muted-foreground", fulfilled: "border-positive/40 bg-positive/10 text-positive",
  broken: "border-risk/40 bg-risk/10 text-risk", overdue: "border-risk/40 bg-risk/10 text-risk",
};

/** Meeting minutes and what the payer promised, kept with the dossier so the next meeting starts from the last one. */
export function MeetingLog(p: Payer) {
  const qc = useQueryClient();
  const list = useServerFn(listPayerMeetings);
  const setStatus = useServerFn(setCommitmentStatus);
  const key = ["payer-meetings", p.hospitalId, p.kind, p.payerId];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => list({ data: p }) });
  const change = async (id: string, status: string) => {
    try {
      const r = await setStatus({ data: { id, status: status as "pending" } });
      if (!r.ok) return void toast.error(r.error);
      await qc.invalidateQueries({ queryKey: key });
    } catch (e) { toast.error(errMsg(e)); }
  };
  const all = data?.meetings.flatMap((m) => m.payer_commitments) ?? [];
  const overdue = data ? all.filter((c) => commitmentOverdue(c, data.today)).length : 0;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">06 / Meeting log & payer commitments</h3>
        {data?.canEdit && <MeetingDialog payer={p} onSaved={() => qc.invalidateQueries({ queryKey: key })} />}
      </div>
      {error && <p role="alert" className="text-sm text-risk">{error instanceof Error ? error.message : "Could not read the meeting log."}</p>}
      {data && !data.meetings.length && <p className="text-sm text-muted-foreground">No meeting recorded with this payer yet.</p>}
      {data && all.length > 0 && <p className="mb-2 text-sm">{all.length} commitment{all.length === 1 ? "" : "s"} recorded · {all.filter((c) => c.status === "fulfilled").length} kept · {all.filter((c) => c.status === "broken").length} broken{overdue ? <span className="font-medium text-risk"> · {overdue} overdue</span> : ""}</p>}
      <ul className="divide-y border-y empty:hidden">
        {data?.meetings.map((m) => (
          <li key={m.id} className="break-inside-avoid py-3 text-sm">
            <p className="font-medium">{indianDate(m.meeting_date)} · {MEETING_TYPES[m.meeting_type] ?? m.meeting_type}</p>
            {(m.hospital_attendees || m.payer_attendees) && <p className="text-xs text-muted-foreground">Hospital: {m.hospital_attendees ?? "—"} · Payer: {m.payer_attendees ?? "—"}</p>}
            <p className="mt-1 whitespace-pre-wrap break-words">{m.summary}</p>
            {m.payer_commitments.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {m.payer_commitments.map((c) => {
                  const late = commitmentOverdue(c, data.today);
                  return (
                    <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-l-2 border-border pl-3">
                      <div className="min-w-0"><p className="break-words">{c.title}</p><p className="text-xs text-muted-foreground">{c.due_date ? `By ${indianDate(c.due_date)}` : "No date agreed"}{c.amount !== null ? ` · ${inr(c.amount)}` : ""}</p></div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${STATUS_TONE[late ? "overdue" : c.status]}`}>{late ? "Overdue" : STATUS_LABEL[c.status] ?? c.status}</span>
                        {data.canEdit && (
                          <Select value={c.status} onValueChange={(v) => change(c.id, v)}>
                            <SelectTrigger className="h-7 w-28 text-xs print:hidden" aria-label={`Status of commitment: ${c.title}`}><SelectValue /></SelectTrigger>
                            <SelectContent>{Object.entries(STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                          </Select>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

type Item = { title: string; dueDate: string; amount: string };
function MeetingDialog({ payer, onSaved }: { payer: Payer; onSaved: () => void }) {
  const save = useServerFn(savePayerMeeting);
  const init = () => ({ meetingDate: "", meetingType: "review", hospitalAttendees: "", payerAttendees: "", summary: "" });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(init);
  const [items, setItems] = useState<Item[]>([]);
  const set = (k: keyof ReturnType<typeof init>, v: string) => setF((p) => ({ ...p, [k]: v }));
  const setItem = (i: number, k: keyof Item, v: string) => setItems((rows) => rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  async function go() {
    if (!f.meetingDate) return void toast.error("Enter the meeting date.");
    if (!f.summary.trim()) return void toast.error("Write what was discussed.");
    if (items.some((i) => !i.title.trim())) return void toast.error("Describe each commitment, or remove the empty one.");
    setBusy(true);
    try {
      const r = await save({ data: { ...payer, ...f, meetingType: f.meetingType as "review",
        commitments: items.map((i) => ({ title: i.title, dueDate: i.dueDate, amount: i.amount ? Number(i.amount) : null })) } });
      if (!r.ok) return void toast.error(r.error);
      toast.success("Meeting recorded");
      onSaved(); setOpen(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setF(init()); setItems([]); } }}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="print:hidden"><Plus className="h-4 w-4" /> Log meeting</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Log payer meeting</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="pm-date">Meeting date</Label><Input id="pm-date" type="date" value={f.meetingDate} onChange={(e) => set("meetingDate", e.target.value)} /></div>
          <div><Label>Meeting type</Label>
            <Select value={f.meetingType} onValueChange={(v) => set("meetingType", v)}>
              <SelectTrigger aria-label="Meeting type"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(MEETING_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label htmlFor="pm-us">Hospital attendees</Label><Input id="pm-us" placeholder="e.g. CFO, RCM Head" maxLength={500} value={f.hospitalAttendees} onChange={(e) => set("hospitalAttendees", e.target.value)} /></div>
          <div><Label htmlFor="pm-them">Payer attendees</Label><Input id="pm-them" placeholder="e.g. Zonal Claims Head" maxLength={500} value={f.payerAttendees} onChange={(e) => set("payerAttendees", e.target.value)} /></div>
          <div className="col-span-2"><Label htmlFor="pm-summary">What was discussed</Label><Textarea id="pm-summary" rows={4} maxLength={4000} value={f.summary} onChange={(e) => set("summary", e.target.value)} /></div>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-medium">Payer commitments</p>
            <Button size="sm" variant="outline" disabled={items.length >= 10} onClick={() => setItems([...items, { title: "", dueDate: "", amount: "" }])}><Plus className="h-4 w-4" /> Add commitment</Button></div>
          {!items.length && <p className="text-xs text-muted-foreground">Add what the payer agreed to do, by when and for how much.</p>}
          <div className="space-y-2">
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_150px_130px_auto]">
                <Input aria-label={`Commitment ${i + 1}`} placeholder="e.g. Release approved claims over 60 days" maxLength={300} value={it.title} onChange={(e) => setItem(i, "title", e.target.value)} />
                <Button size="icon" variant="ghost" className="sm:order-last" aria-label={`Remove commitment ${i + 1}`} onClick={() => setItems(items.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
                <Input aria-label={`Promised date ${i + 1}`} type="date" value={it.dueDate} onChange={(e) => setItem(i, "dueDate", e.target.value)} />
                <Input aria-label={`Amount ${i + 1}`} type="number" min={0} placeholder="Amount ₹" value={it.amount} onChange={(e) => setItem(i, "amount", e.target.value)} />
              </div>
            ))}
          </div>
        </div>
        <DialogFooter><Button onClick={go} disabled={busy}>{busy ? "Saving…" : "Save meeting"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
