import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Sparkles, ClipboardCopy, Save, Printer, FileStack } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addClaimNote } from "@/lib/claims.functions";
import { draftQueryDefense } from "@/lib/query-defense.functions";
import { saveSchemeChecklist } from "@/lib/scheme-checklist.functions";
import { rehydrate, shield } from "@/lib/dpdp-shield";
import { SCENARIOS, SCHEMES, checklist, readiness, detectScheme, type SchemeChecklist, type Scenario, type Scheme } from "@/lib/scheme-deficiency-domain";
import { errMsg } from "./claims-ui";
import { dossierHtml } from "@/lib/scheme-dossier";
import { DossierPackager } from "./dossier-packager";

export type DossierClaim = { externalClaimNo?: string | null; hospital?: string | null; claimedAmount?: number | null; approvedAmount?: number | null };

type Props = { claimId: string; claimCode: string; patientName: string | null; doctorName: string | null; openQuery: string | null; savedChecklist: SchemeChecklist | null; payer: string; dossier?: DossierClaim };

export function SchemeDefense({ claimId, claimCode, patientName, doctorName, openQuery, savedChecklist, payer, dossier }: Props) {
  const expectedScheme = detectScheme(payer);
  const [scheme, setScheme] = useState<Scheme>(expectedScheme ?? savedChecklist?.scheme ?? "pmjay");
  const [scenario, setScenario] = useState<Scenario>(savedChecklist?.scenario ?? "surgical");
  const [done, setDone] = useState<Set<string>>(new Set(savedChecklist?.completed ?? []));
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [dirty, setDirty] = useState(false);
  const saveChecklistFn = useServerFn(saveSchemeChecklist);
  const [query, setQuery] = useState(openQuery ?? "");
  const [clinical, setClinical] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const draftFn = useServerFn(draftQueryDefense);
  const saveNote = useServerFn(addClaimNote);
  const qc = useQueryClient();

  const items = checklist(scheme, scenario);
  const ready = readiness(items, done);
  const names = [{ token: "PATIENT", value: patientName }, { token: "TREATING_DOCTOR", value: doctorName }];
  const q = useMemo(() => shield(query, names), [query, patientName, doctorName]);
  const cl = useMemo(() => shield(clinical, names), [clinical, patientName, doctorName]);
  const maskedCount = Object.values(q.counts).concat(Object.values(cl.counts)).reduce((a, b) => a + b, 0);

  function toggle(i: string) { setDirty(true); setDone((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; }); }

  async function persistChecklist() {
    setSavingChecklist(true);
    try {
      await saveChecklistFn({ data: { claimId, scheme, scenario, completed: [...done] } });
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ["claim", claimId] });
      toast.success("Document checklist saved on this claim.");
    } catch (e) { toast.error(errMsg(e)); } finally { setSavingChecklist(false); }
  }

  async function generate() {
    setBusy(true);
    try {
      const counts: Record<string, number> = {};
      for (const [k, v] of [...Object.entries(q.counts), ...Object.entries(cl.counts)]) counts[k] = (counts[k] ?? 0) + v;
      const r = await draftFn({ data: { claimId, scheme: SCHEMES[scheme], scenario: SCENARIOS[scenario], query: q.masked, clinical: cl.masked, missing: ready.missing, masked: counts } });
      if (!r.ok) { toast.error(r.error); return; }
      if (r.flagged.length) toast.warning(`Draft still uses banned phrases: ${r.flagged.join(", ")}`);
      setDraft(rehydrate(r.draft, { ...q.map, ...cl.map }));
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  async function save() {
    if (!draft) return;
    try {
      await saveNote({ data: { claimId, body: `Scheme query reply draft (${SCHEMES[scheme]}) — staff review required. Personal details were masked before AI drafting (${maskedCount} items).\n\n${draft}`.slice(0, 2000) } });
      await qc.invalidateQueries({ queryKey: ["claim", claimId] });
      toast.success("Saved to claim timeline. Nothing was sent to the portal.");
    } catch (e) { toast.error(errMsg(e)); }
  }

  function print() {
    if (!draft) return;
    const w = window.open("", "_blank"); if (!w) return;
    w.document.title = `Query reply ${claimCode}`;
    const pre = w.document.createElement("pre"); pre.style.cssText = "font:13px/1.5 'IBM Plex Sans',sans-serif;white-space:pre-wrap;padding:32px"; pre.textContent = draft;
    w.document.body.appendChild(pre); w.print();
  }

  function packDossier() {
    if (!savedChecklist || dirty) { toast.error("Save the document checklist first — the dossier uses the saved record."); return; }
    const w = window.open("", "_blank"); if (!w) { toast.error("Allow pop-ups to open the dossier."); return; }
    w.document.write(dossierHtml({ claimCode, patient: patientName, payer, ...dossier, checklist: savedChecklist }));
    w.document.close(); w.focus(); w.print();
  }

  return (
    <section className="mb-4 rounded-md border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Government scheme: documents & query reply</h2>
        <span className="inline-flex items-center gap-1 rounded bg-positive/10 px-2 py-0.5 text-[11px] text-positive"><ShieldCheck className="size-3.5" /> Privacy shield on · personal details masked before AI</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-2 grid grid-cols-2 gap-2">
            <Select value={scheme} disabled={savingChecklist || !!expectedScheme} onValueChange={(v) => { setScheme(v as Scheme); setDone(new Set()); setDirty(true); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(SCHEMES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
            <Select value={scenario} disabled={savingChecklist} onValueChange={(v) => { setScenario(v as Scenario); setDone(new Set()); setDirty(true); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(SCENARIOS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="mb-1 text-[12px] text-muted-foreground">Documents ready: <b className={ready.missing.length ? "text-risk" : "text-positive"}>{ready.done}/{ready.total}</b> · {dirty ? "Unsaved changes" : savedChecklist ? "Saved on claim" : "Not yet saved"}</div>
          <ul className="space-y-1 text-[13px]">{items.map((i) => <li key={i}><label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5" disabled={savingChecklist} checked={done.has(i)} onChange={() => toggle(i)} /><span className={done.has(i) ? "text-muted-foreground line-through" : ""}>{i}</span></label></li>)}</ul>
          <Button className="mt-3" size="sm" variant="outline" disabled={savingChecklist || (!dirty && !!savedChecklist)} onClick={persistChecklist}><Save className="mr-1 size-4" />{savingChecklist ? "Saving…" : "Save document checklist"}</Button>
          <Button className="ml-2 mt-3" size="sm" variant="outline" disabled={!savedChecklist || dirty} onClick={packDossier}><FileStack className="mr-1 size-4" />Print index sheet</Button>
          {savedChecklist ? <DossierPackager disabled={dirty} input={{ claimCode, patient: patientName, payer, ...dossier, checklist: savedChecklist }} /> : null}
          <p className="mt-2 text-[12px] text-muted-foreground">Hospital working checklist; verify requirements and conditional documents against current scheme guidance before confirming.</p>
        </div>
        <div className="space-y-2">
          <Label>Query raised by scheme / CPD</Label>
          <Textarea rows={3} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. Justify ICU stay beyond 3 days" />
          <Label>Clinical summary (key findings, timeline)</Label>
          <Textarea rows={4} value={clinical} onChange={(e) => setClinical(e.target.value)} />
          <details className="text-[12px]"><summary className="cursor-pointer text-muted-foreground">What the AI will see ({maskedCount} details masked)</summary><pre className="mt-1 whitespace-pre-wrap rounded bg-muted p-2 font-mono text-[11px]">{q.masked}{"\n\n"}{cl.masked}</pre></details>
          <Button size="sm" onClick={generate} disabled={busy || query.trim().length < 5}><Sparkles className="mr-1 size-4" />{busy ? "Drafting…" : "Draft reply"}</Button>
        </div>
      </div>
      {draft !== null ? (
        <div className="mt-4 space-y-2">
          <Label>Draft reply — check every fact before using</Label>
          <Textarea rows={12} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(draft); toast.success("Copied for portal"); }}><ClipboardCopy className="mr-1 size-4" />Copy for portal</Button>
            <Button size="sm" variant="outline" onClick={print}><Printer className="mr-1 size-4" />Print / PDF</Button>
            <Button size="sm" onClick={save}><Save className="mr-1 size-4" />Save to timeline</Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
