import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/rcm/app-shell";
import { errMsg } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getPayerGovernance, savePayerContract } from "@/lib/payer-governance.functions";
import { CONTRACT_STATUS, SCORE_MIN_CLAIMS, SCORE_WINDOW_DAYS, type ContractWatch, type PayerScore } from "@/lib/payer-governance";
import { sessionQuery } from "@/lib/queries";
import { indianDate } from "@/lib/rcm-definitions";

const GRADE_TONE: Record<string, string> = {
  A: "border-positive/40 bg-positive/10 text-positive", B: "border-border bg-muted text-foreground",
  C: "border-warning/50 bg-warning/10 text-warning", D: "border-risk/40 bg-risk/10 text-risk",
};
export function GradeBadge({ score }: { score: PayerScore }) {
  if (!score.graded) return <span className="inline-flex rounded border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">Not graded</span>;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-semibold ${GRADE_TONE[score.grade]}`}>Grade {score.grade} <span className="tnum font-normal">· {score.score}/100</span></span>;
}

const WATCH_TONE: Record<string, string> = {
  expired: "border-risk/40 bg-risk/10 text-risk", urgent: "border-risk/40 bg-risk/10 text-risk",
  critical: "border-warning/50 bg-warning/10 text-warning", review: "border-warning/50 bg-warning/10 text-warning",
  safe: "border-positive/40 bg-positive/10 text-positive", ended: "border-border bg-muted text-muted-foreground",
};
export function ContractChip({ watch }: { watch: ContractWatch }) {
  return <span className={`inline-flex whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${WATCH_TONE[watch.level]}`}>{watch.label}</span>;
}

type Governance = Awaited<ReturnType<typeof getPayerGovernance>>;
type Row = Governance["rows"][number];

export function PayerContracts() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const hospitals = session.hospitals as { id: string; name: string }[];
  const [hospitalId, setHospitalId] = useState(hospitals[0]?.id ?? "");
  const load = useServerFn(getPayerGovernance);
  const { data, error } = useQuery({ queryKey: ["payer-governance", hospitalId], queryFn: () => load({ data: { hospitalId } }), enabled: Boolean(hospitalId) });
  if (!hospitalId) return <EmptyState title="No hospital available" description="Your account is not linked to a hospital yet." />;
  const alerts = data?.rows.filter((r) => r.watch?.alert).length ?? 0;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Select value={hospitalId} onValueChange={setHospitalId}>
          <SelectTrigger className="h-9 w-auto min-w-56" aria-label="Hospital"><SelectValue placeholder="Choose hospital" /></SelectTrigger>
          <SelectContent>{hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent>
        </Select>
        {data?.canEdit && <ContractDialog hospitalId={hospitalId} insurers={data.insurers} tpas={data.tpas} />}
      </div>
      {error && <div role="alert"><EmptyState title="Contracts unavailable" description={error instanceof Error ? error.message : "Please try again."} /></div>}
      {!data && !error && <EmptyState title="Loading contracts and grades…" />}
      {data && (
        <>
          {alerts > 0 && <p className="mb-3 border-l-2 border-risk pl-3 text-sm">{alerts} contract{alerts === 1 ? "" : "s"} expired or within 30 days of expiry or tariff review.</p>}
          {!data.rows.length ? <EmptyState title="No contracts or graded payers yet" description="Add each payer's contract dates to get 90, 60 and 30-day alerts." /> : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full min-w-[860px] text-[13px]">
                <thead><tr className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  {["Payer", "Grade", "Realised", "Deducted", "Avg. days to pay", "Contract", "Expiry", "Alert", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
                </tr></thead>
                <tbody>{data.rows.map((r) => <ContractRow key={r.key} r={r} hospitalId={hospitalId} data={data} />)}</tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Grades use claims dated from {indianDate(data.since)} (last {SCORE_WINDOW_DAYS} days) that the payer has finished deciding; at least {SCORE_MIN_CLAIMS} are needed. Realisation 60%, deductions 25%, payment speed 15%. Cash plus TDS counts as realised; deductions include any patient share. Claims handled by a TPA are graded under the TPA. For any other period, open the <Link to="/payer-dossier" className="text-primary hover:underline">payer dossier</Link>.</p>
        </>
      )}
    </div>
  );
}

function ContractRow({ r, hospitalId, data }: { r: Row; hospitalId: string; data: Governance }) {
  const s = r.score, c = r.contract;
  const td = "px-3 py-2 text-muted-foreground";
  return (
    <tr className="border-b border-border/60 last:border-0 hover:bg-muted/30">
      <td className="px-3 py-2 font-medium"><Link to="/payers/$kind/$payerId" params={{ kind: r.kind, payerId: r.payerId }} className="text-primary hover:underline">{r.name}</Link> <span className="text-xs font-normal text-muted-foreground">· {r.kind === "tpa" ? "TPA" : "Insurer"}</span></td>
      <td className="px-3 py-2"><GradeBadge score={s} /></td>
      <td className={`${td} tnum`}>{s.graded ? `${s.realisation.toFixed(1)}%` : "—"}</td>
      <td className={`${td} tnum`}>{s.graded ? `${s.deduction.toFixed(1)}%` : "—"}</td>
      <td className={`${td} tnum`}>{s.graded && s.averageDays !== null ? s.averageDays.toFixed(0) : "—"}</td>
      <td className={td}>{c ? <>{c.reference_no ?? "No number"}<span className="block text-xs">{CONTRACT_STATUS[c.status] ?? c.status}{c.cashless_tier ? ` · ${c.cashless_tier}` : ""}</span></> : "Not recorded"}</td>
      <td className={td}>{c ? <>{indianDate(c.expiry_date)}<span className="block text-xs">Give notice by {indianDate(r.watch?.noticeBy)}</span></> : "—"}</td>
      <td className="px-3 py-2">{r.watch ? <ContractChip watch={r.watch} /> : <span className="text-muted-foreground">—</span>}</td>
      <td className="px-3 py-2 text-right">{data.canEdit && <ContractDialog hospitalId={hospitalId} insurers={data.insurers} tpas={data.tpas} row={r}
        trigger={c ? <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Edit contract for ${r.name}`}><Pencil className="h-3.5 w-3.5" /></Button> : <Button size="sm" variant="outline">Add contract</Button>} />}</td>
    </tr>
  );
}

type Named = { id: string; name: string };
function ContractDialog({ hospitalId, insurers, tpas, row, trigger }: { hospitalId: string; insurers: Named[]; tpas: Named[]; row?: Row; trigger?: React.ReactNode }) {
  const qc = useQueryClient();
  const save = useServerFn(savePayerContract);
  const c = row?.contract;
  const init = () => ({
    payer: row?.key ?? "", referenceNo: c?.reference_no ?? "", startDate: c?.start_date ?? "", expiryDate: c?.expiry_date ?? "", tariffReviewDate: c?.tariff_review_date ?? "",
    noticeDays: String(c?.notice_days ?? 30), cashlessTier: c?.cashless_tier ?? "", settlementDays: c?.settlement_days?.toString() ?? "", status: c?.status ?? "active", notes: c?.notes ?? "",
  });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(init);
  const set = (k: keyof ReturnType<typeof init>, v: string) => setF((p) => ({ ...p, [k]: v }));
  const [kind, payerId] = f.payer.split(":");

  async function go() {
    if ((kind !== "tpa" && kind !== "insurer") || !payerId) return void toast.error("Choose a payer.");
    if (!f.expiryDate) return void toast.error("Enter the contract expiry date.");
    setBusy(true);
    try {
      const r = await save({ data: {
        ...(c ? { id: c.id } : {}), hospitalId, kind, payerId, referenceNo: f.referenceNo, startDate: f.startDate, expiryDate: f.expiryDate, tariffReviewDate: f.tariffReviewDate,
        noticeDays: Number(f.noticeDays || 0), cashlessTier: f.cashlessTier, settlementDays: f.settlementDays ? Number(f.settlementDays) : null,
        status: f.status as "active", notes: f.notes,
      } });
      if (!r.ok) return void toast.error(r.error);
      toast.success("Contract saved");
      ["payer-governance", "daily-digest"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      setOpen(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setF(init()); }}>
      <DialogTrigger asChild>{trigger ?? <Button size="sm">Add contract</Button>}</DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>{c ? "Edit" : "Add"} payer contract</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Label>Payer</Label>
            <Select value={f.payer} onValueChange={(v) => set("payer", v)} disabled={Boolean(row)}>
              <SelectTrigger aria-label="Payer"><SelectValue placeholder="Choose payer" /></SelectTrigger>
              <SelectContent>{tpas.map((p) => <SelectItem key={p.id} value={`tpa:${p.id}`}>{p.name} · TPA</SelectItem>)}{insurers.map((p) => <SelectItem key={p.id} value={`insurer:${p.id}`}>{p.name} · Insurer</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label htmlFor="pc-ref">Agreement / MOU number</Label><Input id="pc-ref" value={f.referenceNo} maxLength={80} onChange={(e) => set("referenceNo", e.target.value)} /></div>
          <div><Label>Status</Label>
            <Select value={f.status} onValueChange={(v) => set("status", v)}>
              <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(CONTRACT_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label htmlFor="pc-start">Start date</Label><Input id="pc-start" type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></div>
          <div><Label htmlFor="pc-expiry">Expiry date</Label><Input id="pc-expiry" type="date" value={f.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} /></div>
          <div><Label htmlFor="pc-review">Tariff review date</Label><Input id="pc-review" type="date" value={f.tariffReviewDate} onChange={(e) => set("tariffReviewDate", e.target.value)} /></div>
          <div><Label htmlFor="pc-notice">Notice period (days)</Label><Input id="pc-notice" type="number" min={0} max={365} value={f.noticeDays} onChange={(e) => set("noticeDays", e.target.value)} /></div>
          <div><Label htmlFor="pc-tier">Cashless tier</Label><Input id="pc-tier" placeholder="e.g. PPN / GIPSA" value={f.cashlessTier} maxLength={80} onChange={(e) => set("cashlessTier", e.target.value)} /></div>
          <div><Label htmlFor="pc-days">Agreed settlement days</Label><Input id="pc-days" type="number" min={1} max={365} value={f.settlementDays} onChange={(e) => set("settlementDays", e.target.value)} /></div>
          <div className="col-span-2"><Label htmlFor="pc-notes">Notes</Label><Textarea id="pc-notes" rows={2} maxLength={2000} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></div>
        </div>
        <DialogFooter><Button onClick={go} disabled={busy}>{busy ? "Saving…" : "Save contract"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
