import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Download, FileSpreadsheet, ShieldCheck, Upload, CheckCircle2, CircleAlert, ChevronRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageHeader } from "./app-shell";
import { errMsg } from "./claims-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { applySetupWorkbook, getSetupReferences, searchSetupHospitals } from "@/lib/setup-workbook.functions";
import { inviteTeamMembers } from "@/lib/setup.functions";
import { SETUP_SHEETS, parseSetupWorkbook, type Grid, type Issue, type SheetKey, type SetupResult } from "@/lib/setup-workbook";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
function saveFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    void navigator.share({ files: [file], title: "RCM Buddy Setup Workbook" }).catch((e: unknown) => { if ((e as DOMException).name !== "AbortError") download(); });
    return;
  }
  download();
  function download() {
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export function SetupWorkbook() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [hospitalId, setHospitalId] = useState("");
  const [template, setTemplate] = useState<Blob | null>(null);
  const [building, setBuilding] = useState(false);
  const [reading, setReading] = useState(false);
  const [sheets, setSheets] = useState<Partial<Record<SheetKey, Grid>> | null>(null);
  const [preview, setPreview] = useState<SetupResult | null>(null);
  const [filename, setFilename] = useState("");
  const [sendInvites, setSendInvites] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const [serverIssues, setServerIssues] = useState<Issue[]>([]);
  const [inviteResults, setInviteResults] = useState<{ email: string; ok: boolean; reason?: string }[] | null>(null);
  const searchFn = useServerFn(searchSetupHospitals), refsFn = useServerFn(getSetupReferences);
  const { data: hospitals, isFetching: finding } = useQuery({ queryKey: ["setup-hospitals", search], queryFn: () => searchFn({ data: { q: search } }) });
  const { data: refs, error: refsError, isFetching: fetchingRefs } = useQuery({ queryKey: ["setup-references", hospitalId], queryFn: () => refsFn({ data: { hospitalId } }), enabled: !!hospitalId });
  const apply = useMutation({ mutationFn: useServerFn(applySetupWorkbook) });
  const invites = useMutation({ mutationFn: useServerFn(inviteTeamMembers) });

  useEffect(() => {
    setTemplate(null); setSheets(null); setPreview(null); setFilename(""); setSaved(null); setSendInvites(false); setServerIssues([]); setInviteResults(null);
  }, [hospitalId]);

  async function prepare() {
    if (!refs) return;
    setBuilding(true);
    try {
      const { buildSetupTemplate } = await import("@/lib/setup-workbook-xlsx");
      const bytes = await buildSetupTemplate(refs, refs.hospital.name);
      setTemplate(new Blob([new Uint8Array(bytes).buffer], { type: XLSX_MIME }));
    } catch { toast.error("Could not prepare the workbook. Please try again."); }
    finally { setBuilding(false); }
  }

  async function read(file: File) {
    if (!refs) return;
    if (!/\.xlsx$/i.test(file.name)) { toast.error("Choose an .xlsx workbook."); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Keep the workbook under 5 MB."); return; }
    setReading(true); setPreview(null); setSheets(null); setSaved(null); setServerIssues([]); setInviteResults(null); setSendInvites(false);
    try {
      const { readSetupWorkbook } = await import("@/lib/setup-workbook-xlsx");
      const grids = await readSetupWorkbook(await file.arrayBuffer());
      const result = parseSetupWorkbook(grids, refs);
      if (!Object.keys(grids).length) throw new Error("None of the setup sheets were found. Download a fresh template.");
      setSheets(grids); setPreview(result); setFilename(file.name);
    } catch (e) { toast.error(errMsg(e)); }
    finally { setReading(false); }
  }

  async function invitePeople(result: SetupResult) {
    try {
      const people = inviteResults ? result.team.filter((p) => inviteResults.some((r) => r.email === p.email && !r.ok)) : result.team;
      if (!people.length) return;
      const r = await invites.mutateAsync({ data: { hospitalId, redirectTo: `${window.location.origin}/auth`, people } });
      setInviteResults((old) => [...(old?.filter((p) => p.ok) ?? []), ...r]);
      for (const key of ["team", "team-members", "hospital-admins", "invitations"]) void qc.invalidateQueries({ queryKey: [key] });
    } catch (e) { toast.error(`Settings are saved, but invitations were not sent: ${errMsg(e)}`); }
  }

  async function save() {
    setConfirm(false);
    if (!sheets || !preview) return;
    try {
      const result = await apply.mutateAsync({ data: { hospitalId, sheets } });
      if (!result.ok) { setServerIssues(result.issues); toast.error("The server found a problem. Nothing was saved."); return; }
      setSaved(result.saved);
      for (const key of ["session", "hospitals", "payers", "payer-contracts", "payer-governance", "short-payment-desk", "rules", "daily-digest", "audit", "hospital", "setup-references"]) void qc.invalidateQueries({ queryKey: [key] });
      if (sendInvites && preview.team.length) await invitePeople(preview);
    } catch (e) { toast.error(errMsg(e)); }
  }
  const busy = apply.isPending || invites.isPending || reading || building;
  const issues = serverIssues.length ? serverIssues : preview?.issues ?? [];

  return <div className="max-w-5xl space-y-5">
    <PageHeader title="Setup Workbook" description="Everything your hospital needs to get started, in one guided Excel workbook." />
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-center gap-2 text-primary"><FileSpreadsheet className="h-6 w-6 shrink-0" /><h2 className="text-lg font-semibold">Fill once. Check together. Get started.</h2></div>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">No jumping between screens. Download the coloured workbook, fill the sheets you need, then upload it here. You review every change before saving.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {[{ n: "1", title: "Download & fill", desc: "Six coloured sheets with hints and dropdown lists.", Icon: Download }, { n: "2", title: "Upload & check", desc: "See row-by-row problems before anything is saved.", Icon: Upload }, { n: "3", title: "Save & invite", desc: "Save settings together; choose whether to invite staff.", Icon: ShieldCheck }].map(({ n, title, desc, Icon }) => <div key={n} className="rounded-lg border border-border bg-muted/30 p-3"><div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{n}</span><Icon className="h-4 w-4 text-muted-foreground" /><h3 className="text-sm font-semibold">{title}</h3></div><p className="mt-2 text-xs text-muted-foreground">{desc}</p></div>)}
      </div>
    </section>

    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-4 flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4 text-primary" /> Choose the hospital</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="setup-search">Find hospital</Label><Input id="setup-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by hospital name" disabled={busy} /></div>
        <div className="space-y-1.5"><Label htmlFor="setup-hospital">Hospital to set up</Label><Select value={hospitalId} onValueChange={setHospitalId} disabled={busy}><SelectTrigger id="setup-hospital"><SelectValue placeholder="Select a hospital" /></SelectTrigger><SelectContent>{hospitals?.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}{h.city ? ` · ${h.city}` : ""}</SelectItem>)}</SelectContent></Select></div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{finding ? "Finding hospitals…" : "First 30 matches shown. Type a name to find more."} Only a Hospital Admin or Super Admin can save setup.</p>
      {refsError && <p role="alert" className="mt-3 text-sm text-risk">{errMsg(refsError)}</p>}
      {hospitalId && fetchingRefs && <p className="mt-3 text-sm text-muted-foreground">Checking hospital access…</p>}
    </section>

    {refs && !refsError && <>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">1 · Your setup template</h2>
          <p className="mt-2 text-sm text-muted-foreground">Prepared for <strong className="text-foreground">{refs.hospital.name}</strong>. Red headings are required; navy headings are optional.</p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm">{SETUP_SHEETS.map((s) => <div key={s.key} className="rounded-md bg-muted/40 px-2 py-2">{s.name}</div>)}</div>
          <div className="mt-4">
            {template ? <Button onClick={() => saveFile(template, "RCM-Buddy-Hospital-Setup.xlsx")}><Download className="mr-2 h-4 w-4" />Download template</Button> : <Button onClick={prepare} disabled={building}>{building ? "Preparing workbook…" : "Prepare template"}</Button>}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Guide and examples are inside. Blank sheets are fine. No patient data, bank details or passwords belong in this workbook.</p>
        </section>
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">2 · Upload your filled workbook</h2>
          <p className="mt-2 text-sm text-muted-foreground">Save it as .xlsx, then choose the file below. Nothing is changed by uploading.</p>
          <div className="mt-4 rounded-lg border border-dashed border-border bg-muted/20 p-4">
            <Label htmlFor="setup-file">Choose setup workbook (.xlsx)</Label>
            <Input id="setup-file" className="mt-2" type="file" accept=".xlsx" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} />
            <p className="mt-2 text-xs text-muted-foreground">Up to 5 MB · 500 rows per sheet · up to 200 team members</p>
          </div>
          {reading && <p className="mt-4 text-sm text-muted-foreground">Checking your workbook…</p>}
          <div className="mt-4 flex gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" /><p>The file is checked on your device. The settings are sent only when you press Save.</p></div>
        </section>
      </div>
      {preview && <section className="rounded-xl border border-border bg-card p-5" aria-label="Workbook review">
        <div className="flex items-start gap-2">{issues.length ? <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-risk" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-positive" />}<div className="min-w-0"><h2 className="font-semibold">{saved !== null ? "Settings saved" : issues.length ? `Fix ${issues.length} problem${issues.length === 1 ? "" : "s"} before saving` : preview.total ? "Workbook is ready to review" : "No setup rows found"}</h2><p className="mt-1 break-all text-xs text-muted-foreground">{filename}</p></div></div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{SETUP_SHEETS.map((s) => <div key={s.key} className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">{s.name}</p><p className="mt-1 text-lg font-semibold">{preview.counts[s.key]} <span className="text-xs font-normal text-muted-foreground">{s.key === "team" ? "to invite" : "to save"}</span></p></div>)}</div>
        {issues.length > 0 && <div role="alert" className="mt-4 max-h-72 overflow-auto rounded-lg border border-risk/30"><ul className="divide-y divide-border">{issues.map((issue, i) => <li key={i} className="px-3 py-2 text-sm"><span className="font-medium">{issue.sheet} · Row {issue.row}</span><p className="mt-0.5 text-risk">{issue.message}</p></li>)}</ul></div>}
        {preview.payload.profile && <div className="mt-4 rounded-lg bg-muted/30 p-3 text-sm"><h3 className="font-medium">Hospital profile changes</h3><p className="mt-1 break-words text-muted-foreground">{Object.entries(preview.payload.profile).map(([k, v]) => `${k.replaceAll("_", " ")}: ${v}`).join(" · ")}</p></div>}
        {sheets && SETUP_SHEETS.filter((s) => preview.counts[s.key] > 0 && s.key !== "hospital" && s.key !== "team").map((def) => {
          const grid = sheets[def.key] ?? [];
          const heading = grid.findIndex((r) => String(r[0] ?? "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase() === (def.cols[0]?.label ?? "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase());
          const rows = grid.slice(heading + 1).filter((r) => r.some((v) => v !== null && String(v).trim()) && !String(r.find((v) => v !== null && String(v).trim()) ?? "").startsWith("↳"));
          return <details key={def.key} className="mt-3 rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Review {def.name} · {rows.length} rows</summary><div className="mt-3 max-h-72 overflow-auto"><table className="w-full text-left text-xs"><thead><tr>{(grid[heading] ?? []).map((h, i) => <th key={i} className="whitespace-nowrap border-b border-border px-2 py-2 font-semibold">{String(h ?? "")}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="max-w-52 break-words border-b border-border px-2 py-2 align-top">{v === null ? "—" : String(v)}</td>)}</tr>)}</tbody></table></div></details>;
        })}
        {!issues.length && saved === null && <>
          <p className="mt-4 text-sm text-muted-foreground">Existing contracts and rules for these payers will be replaced by the values in this upload. Existing contacts with the same name, payer and level will be updated. Anything not listed stays untouched.</p>
          {preview.team.length > 0 && <div className="mt-4 rounded-lg border border-border p-3"><div className="flex items-start gap-2"><Checkbox id="setup-invites" checked={sendInvites} onCheckedChange={(v) => setSendInvites(v === true)} disabled={busy} /><Label htmlFor="setup-invites" className="leading-5">Email invitations to the {preview.team.length} people on the Team sheet</Label></div><p className="mt-2 text-xs text-muted-foreground">Unticked: no invitations are sent. Ticked: invitations send after settings save; any failed invitation is shown separately.</p><ul className="mt-2 space-y-1 text-xs text-muted-foreground">{preview.team.map((p) => <li key={p.email} className="break-all">{p.full_name} · {p.email} · {refs.roles.find((r) => r.key === p.roleKey)?.name}</li>)}</ul></div>}
          <Button className="mt-4" disabled={busy || (!preview.total) || (preview.total === preview.team.length && !sendInvites)} onClick={() => setConfirm(true)}>Save setup for this hospital<ChevronRight className="ml-2 h-4 w-4" /></Button>
        </>}
        {saved !== null && <div className="mt-4 space-y-3"><p className="text-sm text-positive">{saved} settings row{saved === 1 ? "" : "s"} saved for {refs.hospital.name}.{!sendInvites && preview.team.length > 0 ? " No invitations were sent." : ""}</p>
          {sendInvites && !inviteResults && invites.isPending && <p className="text-sm">Sending staff invitations…</p>}
          {inviteResults && <div className="space-y-1">{inviteResults.map((r) => <p key={r.email} className={`break-words text-sm ${r.ok ? "text-positive" : "text-risk"}`}>{r.email}: {r.ok ? "Invitation sent" : r.reason ?? "Not sent"}</p>)}</div>}
          {sendInvites && !invites.isPending && (!inviteResults || inviteResults.some((r) => !r.ok)) && <Button variant="outline" onClick={() => invitePeople(preview)}>Retry unsent invitations</Button>}
          <div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/payers">Review payers & contracts</Link></Button><Button variant="outline" asChild><Link to="/team">Review team</Link></Button><Button variant="outline" asChild><Link to="/sla-rules">Review time targets</Link></Button></div>
        </div>}
      </section>}
      <p className="text-xs text-muted-foreground">This workbook configures an existing hospital; it does not create one. Email connection and passwords are set up separately in Hospital Mailboxes.</p>
    </>}
    <AlertDialog open={confirm} onOpenChange={setConfirm}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Save setup for {refs?.hospital.name}?</AlertDialogTitle><AlertDialogDescription>Matching contracts, contacts and rules will be updated. Omitted rows will not be deleted. {sendInvites ? `After saving, ${preview?.team.length ?? 0} staff invitations will be emailed.` : "No staff invitations will be sent."}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Go back</AlertDialogCancel><AlertDialogAction onClick={save}>Confirm and save</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
