import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { DataTable, errMsg, fmtDate, td, tr } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { inr } from "@/lib/claims-domain";
import { parseAnnexure, summariseSplit } from "@/lib/remittance-domain";
import { matchCandidates, resolveAnnexure, splitReceipt } from "@/lib/revenue.functions";
import { cn } from "@/lib/utils";

type Line = { claim_id: string; claim_code: string; patient: string; outstanding: number; amount: string; tds: string };

/** Split one bank credit (bulk UTR) across many claims, from a pasted payer annexure or picked claims. */
export function SplitReceiptDialog({ r, onDone }: { r: any; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [paste, setPaste] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const resolveRefs = useServerFn(resolveAnnexure);
  const split = useServerFn(splitReceipt);
  const cand = useServerFn(matchCandidates);
  const { data: found } = useQuery({ queryKey: ["split-cand", r.id, search], queryFn: () => cand({ data: { receiptId: r.id, search } }), enabled: open && search.trim().length >= 3 });

  const sum = summariseSplit(Number(r.amount), lines.map((l) => ({ claimCode: l.claim_code, amount: Number(l.amount || 0), tds: Number(l.tds || 0), outstanding: l.outstanding })));
  const add = (c: { id: string; claim_code: string; patient: string; outstanding: number }, amount?: number, tds?: number) =>
    setLines((ls) => ls.some((l) => l.claim_id === c.id) ? ls : [...ls, { claim_id: c.id, claim_code: c.claim_code, patient: c.patient, outstanding: c.outstanding, amount: String(amount ?? c.outstanding), tds: String(tds ?? 0) }]);
  const set = (id: string, k: "amount" | "tds", v: string) => setLines((ls) => ls.map((l) => (l.claim_id === id ? { ...l, [k]: v } : l)));

  async function loadAnnexure() {
    const { lines: parsed, skipped } = parseAnnexure(paste);
    if (!parsed.length) { toast.error("No rows found. Paste claim number, cash paid and TDS columns from Excel."); return; }
    setBusy(true);
    try {
      const res = await resolveRefs({ data: { receiptId: r.id, refs: parsed.map((p) => p.ref) } });
      const byRef = new Map(res.map((x) => [x.ref, x.claim]));
      const miss: string[] = [];
      for (const p of parsed) { const c = byRef.get(p.ref); if (c) add(c, p.amount, p.tds); else miss.push(p.ref); }
      setMissing(miss); setPaste("");
      toast.success(`${parsed.length - miss.length} claims added${miss.length ? `, ${miss.length} not found` : ""}${skipped ? `, ${skipped} rows skipped` : ""}`);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function post() {
    setBusy(true);
    try {
      const res = await split({ data: { receiptId: r.id, lines: lines.map((l) => ({ claim_id: l.claim_id, amount: Number(l.amount), tds: Number(l.tds || 0) })) } });
      toast.success(`${res.claims} claims updated${res.shortPaid ? ` · ${res.shortPaid} short paid` : ""}${Math.abs(res.unallocated) >= 1 ? ` · ${inr(res.unallocated)} left unallocated` : ""}`);
      setOpen(false); setLines([]); setMissing([]); onDone();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline">Split</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle>Split {inr(r.amount)} across claims{r.utr_number ? ` · UTR ${r.utr_number}` : ""} · {fmtDate(r.receipt_date)}</DialogTitle></DialogHeader>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="annexure">Paste payer annexure</Label>
            <Textarea id="annexure" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Copy three columns from the payer's Excel:\nClaim number ⇥ Cash paid ⇥ TDS"} className="tnum text-[12px]" />
            <Button size="sm" className="mt-2" variant="outline" disabled={busy || !paste.trim()} onClick={loadAnnexure}>Add annexure rows</Button>
            {missing.length ? <p className="mt-2 text-[12px] text-risk">Not found in this hospital: {missing.slice(0, 10).join(", ")}{missing.length > 10 ? ` +${missing.length - 10} more` : ""}</p> : null}
          </div>
          <div>
            <Label htmlFor="split-search">Or add a claim</Label>
            <Input id="split-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Claim ID or payer claim number (3+ characters)" />
            <div className="mt-1 max-h-36 overflow-y-auto">
              {(found ?? []).filter((c: any) => c.outstanding > 0).map((c: any) => (
                <button key={c.id} type="button" onClick={() => add({ id: c.id, claim_code: c.claim_code, patient: c.patients?.full_name ?? "", outstanding: c.outstanding })}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 border-b border-border py-1.5 text-left text-[12px] hover:bg-muted">
                  <span className="truncate"><b className="tnum">{c.claim_code}</b> · {c.patients?.full_name}</span><span className="tnum">{inr(c.outstanding)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        {lines.length ? (
          <DataTable head={["Claim", "Outstanding", "Cash allocated", "TDS", ""]}>
            {lines.map((l) => {
              const over = Number(l.amount || 0) + Number(l.tds || 0) > l.outstanding + 1;
              return (
                <tr key={l.claim_id} className={tr}>
                  <td className={td}><span className="tnum">{l.claim_code}</span><p className="text-[11px] text-muted-foreground">{l.patient}</p></td>
                  <td className={`${td} tnum`}>{inr(l.outstanding)}</td>
                  <td className={td}><Input aria-label={`Cash for ${l.claim_code}`} inputMode="decimal" value={l.amount} onChange={(e) => set(l.claim_id, "amount", e.target.value)} className={cn("h-8 w-32 tnum", over && "border-risk")} /></td>
                  <td className={td}><Input aria-label={`TDS for ${l.claim_code}`} inputMode="decimal" value={l.tds} onChange={(e) => set(l.claim_id, "tds", e.target.value)} className="h-8 w-28 tnum" /></td>
                  <td className={`${td} text-right`}><Button size="sm" variant="ghost" onClick={() => setLines((ls) => ls.filter((x) => x.claim_id !== l.claim_id))}>Remove</Button></td>
                </tr>
              );
            })}
          </DataTable>
        ) : <p className="text-[12px] text-muted-foreground">No claims added yet.</p>}
        <div className="grid grid-cols-2 gap-3 rounded-md border border-border p-3 text-[13px] md:grid-cols-4">
          <p>Bank credit<br /><b className="tnum">{inr(r.amount)}</b></p>
          <p>Cash allocated<br /><b className="tnum">{inr(sum.allocated)}</b> <span className="text-muted-foreground">({lines.length} claims)</span></p>
          <p>TDS booked<br /><b className="tnum">{inr(sum.tds)}</b></p>
          <p>Unallocated<br /><b className={cn("tnum", sum.unallocated < -1 ? "text-risk" : sum.fullyAllocated ? "text-positive" : "text-warning")}>{inr(sum.unallocated)}</b></p>
        </div>
        {sum.errors.length && lines.length ? <div className="text-[12px] text-risk">{sum.errors.slice(0, 5).map((e) => <p key={e}>{e}</p>)}</div> : null}
        <p className="text-[12px] text-muted-foreground">All claims update together or not at all. Claims paid below their balance become short paid; use "Resolve gap" on Settlements to classify the difference. Money left unallocated keeps the receipt partly matched.</p>
        <DialogFooter><Button onClick={post} disabled={busy || sum.errors.length > 0}>{busy ? "Posting…" : `Post split to ${lines.length} claims`}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
