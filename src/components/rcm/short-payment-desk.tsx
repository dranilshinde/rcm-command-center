import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, StatCard } from "@/components/rcm/app-shell";
import { Chip, DataTable, errMsg, fmtDate, td, tr } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { inr } from "@/lib/claims-domain";
import { sessionQuery } from "@/lib/queries";
import { DESK_STATE_LABEL, PLATFORM_LIMIT, type DeskState, type LimitSource } from "@/lib/short-payment-desk";
import { deleteContestRule, getContestRules, getShortPaymentDesk, saveContestRule } from "@/lib/short-payment-desk.functions";

const STATE_CHIP: Record<DeskState, string> = { contest: "escalated", below: "cancelled", in_contest: "in_progress", reply_overdue: "denied", closed: "completed" };
const SOURCE_LABEL: Record<LimitSource, string> = { tpa: "TPA limit", insurer: "Insurer limit", hospital: "Hospital limit", platform: "Standard limit" };
const FILTERS = { contest: "Contest now", flying: "Contest sent", below: "Below limit", closed: "Closed", all: "All short payments" } as const;
type Filter = keyof typeof FILTERS;
const inFilter = (f: Filter, s: DeskState) => f === "all" || (f === "flying" ? s === "in_contest" || s === "reply_overdue" : f === s);

export function ShortPaymentDesk({ actions }: { actions: (row: any) => ReactNode }) {
  const load = useServerFn(getShortPaymentDesk);
  const { data, error, isFetching } = useQuery({ queryKey: ["denials", "short-payment-desk"], queryFn: () => load() });
  const [filter, setFilter] = useState<Filter>("contest");
  if (error) return <EmptyState title="Could not load short payments" description={(error as Error).message} />;
  const s = data?.stats;
  const rows = (data?.rows ?? []).filter((r) => inFilter(filter, r.state));
  const many = (data?.hospitals ?? 0) > 1;

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Contest now" value={inr(s?.contestAmount)} tone={s?.contestCount ? "risk" : "default"} hint={`${s?.contestCount ?? 0} at or above the limit`} />
        <StatCard label="Contest sent" value={inr(s?.inContestAmount)} tone={s?.overdueCount ? "warning" : "default"} hint={`${s?.inContestCount ?? 0} awaiting reply · ${s?.overdueCount ?? 0} overdue`} />
        <StatCard label="Below limit" value={inr(s?.belowAmount)} hint={`${s?.belowCount ?? 0} not worth contesting one by one`} />
        <StatCard label="Recovered" value={inr(s?.recovered)} tone="positive" hint="Entered on short-payment records" />
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <SelectTrigger className="h-8 w-auto min-w-44 text-[13px]" aria-label="Show"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(FILTERS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
        </Select>
        <span className="tnum text-[12px] text-muted-foreground">{isFetching ? "Loading…" : `${rows.length} of ${data?.rows.length ?? 0} short payments`}</span>
        <div className="ml-auto"><ContestLimits /></div>
      </div>
      <p className="mb-2 text-[12px] text-muted-foreground">Still owed = approved − received − TDS − adjustments already booked. Each claim is checked against its own hospital's limit, or that hospital's limit for the payer when one is set.</p>
      {!rows.length ? <EmptyState title={`Nothing under “${FILTERS[filter]}”`} description="Claims marked short paid appear here automatically." /> : (
        <DataTable head={["Claim", ...(many ? ["Hospital"] : []), "Payer", "Approved", "Received", "TDS", "Still owed", "Limit", "Stage", ""]}>
          {rows.map((d) => (
            <tr key={d.id} className={tr}>
              <td className={td}><Link to="/claims/$claimId" params={{ claimId: d.claim_id }} className="tnum text-primary hover:underline">{d.claims?.claim_code}</Link></td>
              {many ? <td className={`${td} max-w-40 truncate text-muted-foreground`}>{d.hospital}</td> : null}
              <td className={`${td} max-w-36 truncate text-muted-foreground`}>{d.payer}</td>
              <td className={`${td} tnum`}>{inr(d.approved)}</td>
              <td className={`${td} tnum`}>{inr(d.received)}</td>
              <td className={`${td} tnum`}>{inr(d.tds)}</td>
              <td className={`${td} tnum font-medium`}>{d.state === "closed" ? "—" : inr(d.disputed)}</td>
              <td className={`${td} tnum whitespace-nowrap`}>{inr(d.limit.minAmount)}<div className="text-[11px] text-muted-foreground">{SOURCE_LABEL[d.limit.source as LimitSource]}</div></td>
              <td className={td}><Chip value={STATE_CHIP[d.state as DeskState]} label={d.state === "reply_overdue" ? `Reply overdue · ${d.daysWaiting}d` : DESK_STATE_LABEL[d.state as DeskState]} />{d.status === "appealed" && d.appeal_submitted_at ? <div className="tnum mt-0.5 text-[11px] text-muted-foreground">Sent {fmtDate(d.appeal_submitted_at)}</div> : null}</td>
              <td className={`${td} whitespace-nowrap text-right`}>{actions(d)}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}

function ContestLimits() {
  const { data: session } = useQuery(sessionQuery);
  const hospitals = ((session as any)?.hospitals ?? []) as { id: string; name: string }[];
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const hospitalId = picked || hospitals[0]?.id || "";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Settings2 className="mr-1.5 h-3.5 w-3.5" />Contest limits</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>Contest limits</DialogTitle></DialogHeader>
        {!hospitals.length ? <p className="text-[13px] text-muted-foreground">No hospital is available in your access.</p> : (
          <>
            <div><Label>Hospital</Label>
              <Select value={hospitalId} onValueChange={setPicked}>
                <SelectTrigger aria-label="Hospital"><SelectValue /></SelectTrigger>
                <SelectContent>{hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {open ? <LimitEditor key={hospitalId} hospitalId={hospitalId} /> : null}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function LimitEditor({ hospitalId }: { hospitalId: string }) {
  const qc = useQueryClient();
  const load = useServerFn(getContestRules);
  const save = useServerFn(saveContestRule);
  const remove = useServerFn(deleteContestRule);
  const { data, error } = useQuery({ queryKey: ["contest-rules", hospitalId], queryFn: () => load({ data: { hospitalId } }) });
  const [base, setBase] = useState<{ min: string; days: string; copay: boolean } | null>(null);
  const [payer, setPayer] = useState("");
  const [payerMin, setPayerMin] = useState("");
  const [busy, setBusy] = useState(false);
  if (error) return <p className="text-[13px] text-risk">{(error as Error).message}</p>;
  if (!data) return <p className="text-[13px] text-muted-foreground">Loading…</p>;

  const saved = data.rules.find((r) => !r.insurer_id && !r.tpa_id);
  const f = base ?? { min: String(Number(saved?.min_amount ?? PLATFORM_LIMIT.minAmount)), days: String(saved?.reply_days ?? PLATFORM_LIMIT.replyDays), copay: saved?.exclude_copay ?? PLATFORM_LIMIT.excludeCopay };
  const names = new Map<string, string>([...data.tpas.map((t) => [`tpa:${t.id}`, `${t.name} (TPA)`] as const), ...data.insurers.map((i) => [`insurer:${i.id}`, `${i.name} (Insurer)`] as const)]);
  const overrides = data.rules.filter((r) => r.insurer_id || r.tpa_id).map((r) => ({ ...r, key: r.tpa_id ? `tpa:${r.tpa_id}` : `insurer:${r.insurer_id}` }));
  const off = !data.canEdit || busy;

  async function run(job: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) {
    setBusy(true);
    try {
      const res = await job();
      if (!res.ok) { toast.error(res.error); return false; }
      toast.success(done);
      await Promise.all([qc.invalidateQueries({ queryKey: ["contest-rules", hospitalId] }), qc.invalidateQueries({ queryKey: ["denials"] })]);
      return true;
    } catch (e) { toast.error(errMsg(e)); return false; } finally { setBusy(false); }
  }
  const amount = (v: string) => { const n = Number(v); return v.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null; };

  async function saveBase() {
    const min = amount(f.min); const days = Number(f.days);
    if (min === null) { toast.error("Enter the limit in rupees."); return; }
    if (!Number.isInteger(days) || days < 1 || days > 180) { toast.error("Reply days must be between 1 and 180."); return; }
    if (await run(() => save({ data: { hospitalId, payerType: "hospital", payerId: null, minAmount: min, excludeCopay: f.copay, replyDays: days } }), "Hospital limit saved")) setBase(null);
  }
  async function addPayer() {
    const min = amount(payerMin); const [type, id] = payer.split(":");
    if (!id || (type !== "tpa" && type !== "insurer")) { toast.error("Choose a payer."); return; }
    if (min === null) { toast.error("Enter the limit in rupees."); return; }
    if (await run(() => save({ data: { hospitalId, payerType: type, payerId: id, minAmount: min } }), "Payer limit saved")) { setPayer(""); setPayerMin(""); }
  }

  return (
    <div className="space-y-4">
      {!data.canEdit ? <p className="rounded border border-border bg-muted/40 p-2 text-[12px] text-muted-foreground">Only this hospital's administrators can change these limits.</p> : null}
      <section className="rounded-lg border border-border p-3">
        <h3 className="text-[13px] font-semibold">This hospital's limit</h3>
        <p className="mb-2 text-[12px] text-muted-foreground">{saved ? "Applies to every payer without its own limit below." : `Not set yet — the standard ${inr(PLATFORM_LIMIT.minAmount)} is in use.`}</p>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="sp-min">Contest when still owed is at least (₹)</Label><Input id="sp-min" inputMode="decimal" value={f.min} disabled={off} onChange={(e) => setBase({ ...f, min: e.target.value })} /></div>
          <div><Label htmlFor="sp-days">Days to wait for the payer's reply</Label><Input id="sp-days" inputMode="numeric" value={f.days} disabled={off} onChange={(e) => setBase({ ...f, days: e.target.value })} /></div>
          <label className="col-span-2 flex items-center gap-2 text-[13px]"><Switch checked={f.copay} disabled={off} onCheckedChange={(v) => setBase({ ...f, copay: v })} />Leave the patient's co-pay out of the amount still owed</label>
        </div>
        <div className="mt-3 text-right"><Button size="sm" onClick={saveBase} disabled={off}>Save hospital limit</Button></div>
      </section>
      <section className="rounded-lg border border-border p-3">
        <h3 className="text-[13px] font-semibold">Different limit for a payer</h3>
        <p className="mb-2 text-[12px] text-muted-foreground">A TPA's limit is used first, then the insurer's, then the hospital's.</p>
        {overrides.length ? (
          <ul className="mb-3 divide-y divide-border rounded border border-border">
            {overrides.map((r) => (
              <li key={r.key} className="flex items-center gap-2 px-2 py-1.5 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{names.get(r.key) ?? "Payer no longer listed"}</span>
                <span className="tnum font-medium">{inr(Number(r.min_amount))}</span>
                <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Remove limit for ${names.get(r.key) ?? "payer"}`} disabled={off} onClick={() => run(() => remove({ data: { id: r.id! } }), "Payer limit removed")}><Trash2 className="h-3.5 w-3.5" /></Button>
              </li>
            ))}
          </ul>
        ) : <p className="mb-3 text-[12px] text-muted-foreground">No payer has its own limit at this hospital.</p>}
        <div className="grid grid-cols-[minmax(0,1fr)_110px_auto] items-end gap-2">
          <div><Label>Payer</Label>
            <Select value={payer} onValueChange={setPayer} disabled={off}>
              <SelectTrigger aria-label="Payer"><SelectValue placeholder="Choose TPA or insurer" /></SelectTrigger>
              <SelectContent>{[...names].map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label htmlFor="sp-payer-min">Limit (₹)</Label><Input id="sp-payer-min" inputMode="decimal" value={payerMin} disabled={off} onChange={(e) => setPayerMin(e.target.value)} /></div>
          <Button size="sm" variant="outline" onClick={addPayer} disabled={off}>Save</Button>
        </div>
      </section>
    </div>
  );
}
