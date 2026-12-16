import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardCopy, FileSignature, Printer, Save, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { addClaimNote } from "@/lib/claims.functions";
import { rehydrate, shield } from "@/lib/dpdp-shield";
import { LETTER_ENCLOSURES, LETTER_LEVELS, letterTitle, type LetterLevel } from "@/lib/recovery-letter";
import { draftRecoveryLetter } from "@/lib/recovery-letter.functions";
import { errMsg } from "./claims-ui";

type Props = { denialId: string; claimId: string; claimCode: string; kind: string; patientName: string | null; reason: string | null };

export function RecoveryLetter({ denialId, claimId, claimCode, kind, patientName, reason: savedReason }: Props) {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<LetterLevel>("l1");
  const [reason, setReason] = useState(savedReason ?? "");
  const [notes, setNotes] = useState("");
  const [enc, setEnc] = useState<string[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const draftFn = useServerFn(draftRecoveryLetter);
  const saveNote = useServerFn(addClaimNote);
  const qc = useQueryClient();
  const title = letterTitle(kind);
  const names = [{ token: "PATIENT", value: patientName }];
  const r = useMemo(() => shield(reason, names), [reason, patientName]);
  const n = useMemo(() => shield(notes, names), [notes, patientName]);
  const masked = Object.values(r.counts).concat(Object.values(n.counts)).reduce((a, b) => a + b, 0);

  async function generate() {
    setBusy(true);
    try {
      const res = await draftFn({ data: { denialId, level, reason: r.masked, notes: n.masked, enclosures: enc } });
      if (!res.ok) { toast.error(res.error); return; }
      if (res.flagged.length) toast.warning(`Draft still uses banned phrases: ${res.flagged.join(", ")}`);
      setDraft(rehydrate(res.draft, { ...res.tokens, ...r.map, ...n.map, ...(patientName ? { "[PATIENT]": patientName } : {}) }));
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  async function save() {
    if (!draft) return;
    try {
      await saveNote({ data: { claimId, body: `${title} draft (${LETTER_LEVELS[level]}) — staff review required; not sent to the payer.\n\n${draft}`.slice(0, 2000) } });
      await qc.invalidateQueries({ queryKey: ["claim", claimId] });
      toast.success("Saved to claim timeline. Nothing was sent to the payer.");
    } catch (e) { toast.error(errMsg(e)); }
  }

  function print() {
    if (!draft) return;
    const w = window.open("", "_blank"); if (!w) { toast.error("Allow pop-ups to print the letter."); return; }
    w.document.title = `${title} ${claimCode}`;
    const pre = w.document.createElement("pre"); pre.style.cssText = "font:13px/1.6 'IBM Plex Sans',sans-serif;white-space:pre-wrap;padding:40px;max-width:720px"; pre.textContent = draft;
    w.document.body.appendChild(pre); w.print();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="mr-1"><FileSignature className="mr-1 size-4" />Letter</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{title} — {claimCode}</DialogTitle></DialogHeader>
        <p className="inline-flex items-center gap-1 text-[12px] text-positive"><ShieldCheck className="size-3.5" /> Patient name, claim numbers and bank references are masked before AI drafting.</p>
        <div className="space-y-2">
          <Label>Addressed to</Label>
          <Select value={level} onValueChange={(v) => setLevel(v as LetterLevel)}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(LETTER_LEVELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
          <Label>Payer's stated reason</Label>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Deduction under package rate; no break-up shared" />
          <Label>Hospital's points (clinical or contract facts to rely on)</Label>
          <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Label>Enclosures you will attach</Label>
          <div className="grid grid-cols-1 gap-1 text-[13px] sm:grid-cols-2">{LETTER_ENCLOSURES.map((e) => (
            <label key={e} className="flex items-center gap-2"><input type="checkbox" checked={enc.includes(e)} onChange={() => setEnc((s) => (s.includes(e) ? s.filter((x) => x !== e) : [...s, e]))} />{e}</label>
          ))}</div>
          <Button size="sm" onClick={generate} disabled={busy}><Sparkles className="mr-1 size-4" />{busy ? "Drafting…" : draft === null ? "Draft letter" : "Draft again"}</Button>
          {masked ? <span className="ml-2 text-[12px] text-muted-foreground">{masked} personal details masked in your text</span> : null}
        </div>
        {draft !== null ? (
          <div className="space-y-2">
            <Label>Draft — check every figure and fact before sending</Label>
            <Textarea rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} />
            {draft.length > 1850 ? <p className="text-[12px] text-risk">The claim timeline keeps only the first part of a long letter. Copy or print the full text.</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(draft); toast.success("Copied"); }}><ClipboardCopy className="mr-1 size-4" />Copy</Button>
              <Button size="sm" variant="outline" onClick={print}><Printer className="mr-1 size-4" />Print / PDF</Button>
              <Button size="sm" onClick={save}><Save className="mr-1 size-4" />Save to timeline</Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
