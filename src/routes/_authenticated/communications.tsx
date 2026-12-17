import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/rcm/app-shell";
import { errMsg } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { CHANNELS, PLACEHOLDERS, SAMPLE_VALUES, TEMPLATE_CATEGORIES, mailtoLink, renderTemplate, unknownTokens, type Channel, type MergeValues, type Placeholder } from "@/lib/comm-templates";
import { getClaimMergeValues, listCommTemplates, listOutboundMessages, logOutboundMessage, saveCommTemplate } from "@/lib/comm-templates.functions";
import { sessionQuery } from "@/lib/queries";
import { TpaReminders } from "@/components/rcm/tpa-reminders";

type Template = { id: string; hospital_id: string | null; name: string; category: string; subject: string; body: string; is_active: boolean };
const templatesQuery = (hospitalId: string | null) => queryOptions({ queryKey: ["comm-templates", hospitalId], queryFn: () => listCommTemplates({ data: { hospitalId } }) });
const logQuery = (hospitalId: string, page: number, search: string) => queryOptions({ queryKey: ["outbound-log", hospitalId, page, search], queryFn: () => listOutboundMessages({ data: { hospitalId, page, search } }), placeholderData: keepPreviousData });

export const Route = createFileRoute("/_authenticated/communications")({
  head: () => ({
    meta: [
      { title: "Communications — RCM Buddy" },
      { name: "description", content: "Message templates with placeholders and a permanent log of messages sent to TPAs and insurers." },
      { property: "og:title", content: "Communications — RCM Buddy" },
      { property: "og:description", content: "Message templates and a permanent outbound message log." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Communications,
});

const PLATFORM = "platform";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Communications() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const hospitals = session.hospitals as { id: string; name: string }[];
  const [scope, setScope] = useState<string>(hospitals[0]?.id ?? PLATFORM);
  const hospitalId = scope === PLATFORM ? null : scope;
  const { data, error } = useQuery(templatesQuery(hospitalId));
  const templates = (data ?? []) as Template[];
  if (error) return <EmptyState title="Could not load templates" description={(error as Error).message} />;
  return (
    <div>
      <PageHeader title="Communications" description="Reusable message templates and a permanent record of what was sent to TPAs and insurers. Pending-claim reminders go from the hospital mailbox once it is connected; other messages are sent from your own mail or phone and recorded here." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Label>Hospital</Label>
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger className="h-9 w-auto min-w-56" aria-label="Hospital"><SelectValue /></SelectTrigger>
          <SelectContent>
            {session.isSuperAdmin && <SelectItem value={PLATFORM}>Platform templates (all hospitals)</SelectItem>}
            {hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Tabs defaultValue={hospitalId ? "compose" : "templates"} key={hospitalId ? "h" : "p"}>
        <TabsList>
          {hospitalId && <TabsTrigger value="compose">Compose</TabsTrigger>}
          {hospitalId && <TabsTrigger value="reminders">TPA reminders</TabsTrigger>}
          <TabsTrigger value="templates">Templates</TabsTrigger>
          {hospitalId && <TabsTrigger value="log">Outbound log</TabsTrigger>}
        </TabsList>
        {hospitalId && <TabsContent value="compose"><Compose key={hospitalId} hospitalId={hospitalId} templates={templates.filter((t) => t.is_active)} /></TabsContent>}
        {hospitalId && <TabsContent value="reminders"><TpaReminders key={hospitalId} hospitalId={hospitalId} templates={templates.filter((t) => t.is_active)} /></TabsContent>}
        <TabsContent value="templates"><TemplateStudio key={scope} hospitalId={hospitalId} templates={templates} isSuperAdmin={session.isSuperAdmin} /></TabsContent>
        {hospitalId && <TabsContent value="log"><OutboundLog key={hospitalId} hospitalId={hospitalId} /></TabsContent>}
      </Tabs>
    </div>
  );
}

function Compose({ hospitalId, templates }: { hospitalId: string; templates: Template[] }) {
  const [templateId, setTemplateId] = useState("");
  const [claimNo, setClaimNo] = useState("");
  const [claimId, setClaimId] = useState<string | null>(null);
  const [values, setValues] = useState<MergeValues>({});
  const [channel, setChannel] = useState<Channel>("email");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const lookup = useServerFn(getClaimMergeValues);
  const record = useServerFn(logOutboundMessage);
  const qc = useQueryClient();
  const template = templates.find((t) => t.id === templateId);
  const left = useMemo(() => renderTemplate(`${subject}\n${body}`, {}).missing, [subject, body]);

  function fill(t: Template | undefined, v: MergeValues) {
    if (!t) return;
    setSubject(renderTemplate(t.subject, v).text);
    setBody(renderTemplate(t.body, v).text);
  }
  async function findClaim() {
    if (claimNo.trim().length < 2) { toast.error("Enter a claim number."); return; }
    setBusy(true);
    try {
      const r = await lookup({ data: { hospitalId, claimNo: claimNo.trim() } });
      setValues(r.values); setClaimId(r.claimId); fill(template, r.values);
      if (!r.found) { toast.error(r.error); return; }
      if (r.recipient && !recipient) setRecipient(r.recipient);
      toast.success("Claim details filled in.");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function save() {
    setBusy(true);
    try {
      const r = await record({ data: { hospitalId, claimId, templateId: template?.id ?? null, templateName: template?.name ?? null, channel, recipient, subject, body } });
      if (!r.ok) { toast.error(r.error); return; }
      await qc.invalidateQueries({ queryKey: ["outbound-log"] });
      toast.success("Recorded in the outbound log.");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <section className="space-y-3 rounded-md border bg-card p-4">
        <div>
          <Label>Template</Label>
          <Select value={templateId} onValueChange={(id) => { setTemplateId(id); fill(templates.find((t) => t.id === id), values); }}>
            <SelectTrigger aria-label="Template"><SelectValue placeholder="Choose a template" /></SelectTrigger>
            <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}{t.hospital_id ? "" : " (platform)"}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="claim-no">Claim number (optional)</Label>
          <div className="flex gap-2">
            <Input id="claim-no" value={claimNo} onChange={(e) => setClaimNo(e.target.value)} placeholder="Ours or the payer's" onKeyDown={(e) => { if (e.key === "Enter") void findClaim(); }} />
            <Button variant="outline" onClick={findClaim} disabled={busy}>Fill</Button>
          </div>
          <p className="mt-1 text-[12px] text-muted-foreground">{claimId ? "Linked to this claim in the log." : "Fills amounts, payer and dates from the claim."}</p>
        </div>
        <div>
          <Label>Sent by</Label>
          <Select value={channel} onValueChange={(v) => setChannel(v as Channel)}>
            <SelectTrigger aria-label="Sent by"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(CHANNELS) as Channel[]).map((c) => <SelectItem key={c} value={c}>{CHANNELS[c]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="recipient">Recipient</Label>
          <Input id="recipient" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder={channel === "email" ? "claims@tpa.example" : "Name or number"} maxLength={320} />
        </div>
      </section>
      <section className="space-y-3 rounded-md border bg-card p-4">
        <div><Label htmlFor="subject">Subject</Label><Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} /></div>
        <div><Label htmlFor="message">Message</Label><Textarea id="message" rows={14} value={body} onChange={(e) => setBody(e.target.value)} maxLength={8000} className="font-mono text-[13px]" /></div>
        {left.length > 0 && <p role="status" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-[13px] text-destructive">Still to fill: {left.map((k) => `{{${k}}}`).join(", ")}. Type over them or remove them before recording.</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={async () => { await navigator.clipboard.writeText(body); toast.success("Message copied."); }} disabled={!body}>Copy message</Button>
          {channel === "email" && <Button variant="outline" asChild><a href={mailtoLink(recipient, subject, body)} aria-disabled={!body}>Open in mail app</a></Button>}
          <Button onClick={save} disabled={busy || !body.trim() || recipient.trim().length < 2 || left.length > 0}>{busy ? "Recording…" : "Record as sent"}</Button>
        </div>
        <p className="text-[12px] text-muted-foreground">Recording does not send anything. Send the message yourself, then record it; log entries can never be edited or deleted.</p>
      </section>
    </div>
  );
}

function TemplateStudio({ hospitalId, templates, isSuperAdmin }: { hospitalId: string | null; templates: Template[]; isSuperAdmin: boolean }) {
  const blank: Template = { id: "", hospital_id: hospitalId, name: "", category: "followup", subject: "", body: "", is_active: true };
  const [draft, setDraft] = useState<Template>(blank);
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveCommTemplate);
  const qc = useQueryClient();
  const readOnly = draft.hospital_id === null && !isSuperAdmin;
  const unknown = unknownTokens(`${draft.subject}\n${draft.body}`);
  const preview = renderTemplate(draft.body, SAMPLE_VALUES).text;
  const set = (p: Partial<Template>) => setDraft((d) => ({ ...d, ...p }));

  async function go() {
    setBusy(true);
    try {
      const r = await save({ data: { id: draft.id || null, hospitalId: draft.hospital_id, name: draft.name, category: draft.category, subject: draft.subject, body: draft.body, active: draft.is_active } });
      if (!r.ok) { toast.error(r.error); return; }
      await qc.invalidateQueries({ queryKey: ["comm-templates"] });
      toast.success("Template saved."); setDraft(blank);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <section className="rounded-md border bg-card p-2">
        <Button variant="outline" size="sm" className="mb-2 w-full" onClick={() => setDraft(blank)}>New template</Button>
        {templates.length === 0 && <p className="p-2 text-[13px] text-muted-foreground">No templates yet.</p>}
        <ul className="space-y-1">
          {templates.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setDraft(t)} className={`w-full rounded-md px-2 py-2 text-left text-[13px] hover:bg-muted ${draft.id === t.id ? "bg-muted" : ""}`}>
                <span className="block truncate font-medium">{t.name}</span>
                <span className="text-[12px] text-muted-foreground">{TEMPLATE_CATEGORIES[t.category as keyof typeof TEMPLATE_CATEGORIES] ?? t.category} · {t.hospital_id ? "This hospital" : "Platform"}{t.is_active ? "" : " · Off"}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3 rounded-md border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{draft.id ? "Edit template" : "New template"}</h2>
          <label className="flex items-center gap-2 text-[12px] text-muted-foreground">{draft.is_active ? "On" : "Off"}<Switch checked={draft.is_active} disabled={readOnly} onCheckedChange={(v) => set({ is_active: v })} aria-label="Template in use" /></label>
        </div>
        {readOnly && <p className="text-[12px] text-muted-foreground">Platform templates can only be changed by Super Admins. Create your own hospital template instead.</p>}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <div><Label htmlFor="t-name">Name</Label><Input id="t-name" value={draft.name} disabled={readOnly} onChange={(e) => set({ name: e.target.value })} maxLength={120} /></div>
          <div>
            <Label>Category</Label>
            <Select value={draft.category} onValueChange={(v) => set({ category: v })} disabled={readOnly}>
              <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(TEMPLATE_CATEGORIES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div><Label htmlFor="t-subject">Subject</Label><Input id="t-subject" value={draft.subject} disabled={readOnly} onChange={(e) => set({ subject: e.target.value })} maxLength={200} /></div>
        <div><Label htmlFor="t-body">Message</Label><Textarea id="t-body" rows={10} value={draft.body} disabled={readOnly} onChange={(e) => set({ body: e.target.value })} maxLength={6000} className="font-mono text-[13px]" /></div>
        <div>
          <p className="mb-1 text-[12px] text-muted-foreground">Placeholders — click to add to the message:</p>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(PLACEHOLDERS) as Placeholder[]).map((k) => <button key={k} type="button" disabled={readOnly} title={PLACEHOLDERS[k]} onClick={() => set({ body: `${draft.body}{{${k}}}` })} className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[12px] hover:bg-accent disabled:opacity-50">{`{{${k}}}`}</button>)}
          </div>
        </div>
        {unknown.length > 0 && <p role="alert" className="text-[13px] text-destructive">Unknown placeholder: {unknown.map((u) => `{{${u}}}`).join(", ")}</p>}
        {draft.body && <div><p className="mb-1 text-[12px] text-muted-foreground">Preview with sample values</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-sans text-[13px]">{preview}</pre></div>}
        <Button size="sm" onClick={go} disabled={busy || readOnly || unknown.length > 0 || draft.name.trim().length < 2 || !draft.body.trim()}>{busy ? "Saving…" : "Save template"}</Button>
      </section>
    </div>
  );
}

function OutboundLog({ hospitalId }: { hospitalId: string }) {
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, isFetching } = useQuery(logQuery(hospitalId, page, search));
  if (error) return <EmptyState title="Could not load the outbound log" description={(error as Error).message} />;
  const pages = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;
  return (
    <div>
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(text); }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search claim, recipient or subject" className="max-w-sm" aria-label="Search the outbound log" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      {!data ? <p className="text-[13px] text-muted-foreground">Loading…</p> : data.rows.length === 0 ? <EmptyState title="No messages recorded" description="Messages recorded from Compose appear here and can never be edited or deleted." /> : (
        <ul className={`divide-y rounded-md border bg-card ${isFetching ? "opacity-60" : ""}`}>
          {data.rows.map((m) => (
            <li key={m.id} className="p-3 text-[13px]">
              <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 text-left" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{m.subject || m.template_name || "Message"}</span>
                  <span className="block truncate text-[12px] text-muted-foreground">{CHANNELS[m.channel as Channel] ?? m.channel} to {m.recipient}{m.claim_code ? ` · ${m.claim_code}` : ""} · {m.by}</span>
                </span>
                <span className="shrink-0 text-[12px] text-muted-foreground">{when(m.created_at)}</span>
              </button>
              {open === m.id && (
                <div className="mt-2">
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-sans">{m.body}</pre>
                  <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">Fingerprint {m.body_sha256}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.pageSize && (
        <div className="mt-3 flex items-center gap-2 text-[13px]">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {pages} · {data.total} messages</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
