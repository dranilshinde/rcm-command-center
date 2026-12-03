import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { errMsg } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { inr } from "@/lib/claims-domain";
import { VARIANCE_CATEGORIES, type VarianceCategory } from "@/lib/remittance-domain";
import { resolveVariance } from "@/lib/revenue.functions";
import { cn } from "@/lib/utils";

/** Close the unpaid gap on a paid claim with an explicit, audited category. */
export function ResolveGapDialog({ claimId, claimCode, gap, size = "sm" }: { claimId: string; claimCode: string; gap: number; size?: "sm" | "default" }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<VarianceCategory>("ppn_discount");
  const [amount, setAmount] = useState(String(Math.round(gap * 100) / 100));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const resolve = useServerFn(resolveVariance);
  async function go() {
    setBusy(true);
    try {
      const r = await resolve({ data: { claimId, category, amount: Number(amount), reason } });
      toast.success(category === "disputed" ? "Dispute recorded — recovery record opened in Denials" : r.remaining < 1 ? "Gap closed — claim balance is now zero" : `Recorded — ${inr(r.remaining)} still open`);
      ["settlements", "claims", "claim", "ar", "denials"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      setOpen(false);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size={size} variant="outline">Resolve gap</Button></DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Resolve {inr(gap)} gap on {claimCode}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div role="radiogroup" aria-label="How should this gap be resolved?" className="grid gap-2">
            {VARIANCE_CATEGORIES.map((v) => (
              <button key={v.value} type="button" role="radio" aria-checked={category === v.value} onClick={() => setCategory(v.value)}
                className={cn("rounded-md border p-2.5 text-left", category === v.value ? "border-primary bg-primary/5" : "border-border")}>
                <p className="text-[13px] font-semibold">{v.label}</p>
                <p className="text-[12px] text-muted-foreground">{v.help}</p>
              </button>
            ))}
          </div>
          <div><Label htmlFor="gap-amount">Amount (₹)</Label><Input id="gap-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div><Label htmlFor="gap-reason">Reason / reference</Label><Textarea id="gap-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. PPN tariff clause 4.2, room-rent proportionate deduction, settlement letter ref…" /></div>
          <p className="text-[12px] text-muted-foreground">Every entry is permanent and stamped with your name. It does not change the cash or TDS received.</p>
        </div>
        <DialogFooter><Button onClick={go} disabled={busy || !(Number(amount) > 0) || reason.trim().length < 3}>{busy ? "Saving…" : "Record resolution"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
