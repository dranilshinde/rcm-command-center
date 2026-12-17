import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/rcm/app-shell";
import { errMsg } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { inr } from "@/lib/rcm-definitions";
import { WEEKDAYS } from "@/lib/tpa-reminders";
import { getTpaReminderCsv, getTpaReminders, saveTpaReminderSettings, sendTpaReminder } from "@/lib/tpa-reminders.functions";

const remindersQuery = (hospitalId: string) => queryOptions({ queryKey: ["tpa-reminders", hospitalId], queryFn: () => getTpaReminders({ data: { hospitalId } }) });
const BUILT_IN = "built-in";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const DAYS = Object.entries(WEEKDAYS).map(([n, label]) => ({ n: Number(n), label }));

export function TpaReminders({ hospitalId, templates }: { hospitalId: string; templates: { id: string; name: string; hospital_id: string | null }[] }) {
  const { data, error, isPending } = useQuery(remindersQuery(hospitalId));
  const qc = useQueryClient();
  const save = useServerFn(saveTpaReminderSettings);
  const send = useServerFn(sendTpaReminder);
  const csv = useServerFn(getTpaReminderCsv);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ autoSend: false, sendDays: [1], minDays: "7", ccEmail: "", templateId: BUILT_IN });
  useEffect(() => {
    if (data) setForm({ autoSend: data.settings.autoSend, sendDays: data.settings.sendDays, minDays: String(data.settings.minDays), ccEmail: data.settings.ccEmail, templateId: data.settings.templateId ?? BUILT_IN });
  }, [data]);

  if (error) return <EmptyState title="Could not load reminders" description={(error as Error).message} />;
  if (isPending || !data) return <p className="py-8 text-sm text-muted-foreground">Preparing pending claims by payer…</p>;
  const refresh = () => qc.invalidateQueries({ queryKey: ["tpa-reminders", hospitalId] });

  async function saveSettings() {
    const minDays = Number(form.minDays);
    if (!Number.isInteger(minDays) || minDays < 0 || minDays > 365) { toast.error("Days pending must be a whole number from 0 to 365."); return; }
    setBusy("settings");
    try {
      const r = await save({ data: { hospitalId, autoSend: form.autoSend, sendDays: form.sendDays, minDays, ccEmail: form.ccEmail, templateId: form.templateId === BUILT_IN ? null : form.templateId } });
      if (!r.ok) { toast.error(r.error); return; }
      await refresh(); toast.success("Reminder settings saved.");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  }
  async function download(payerKey: string) {
    setBusy(payerKey);
    try {
      const r = await csv({ data: { hospitalId, payerKey } });
      const url = URL.createObjectURL(new Blob(["\uFEFF", r.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = r.fileName; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  }
  async function deliver(payerKey: string, mode: "send" | "record") {
    setBusy(payerKey);
    try {
      const r = await send({ data: { hospitalId, payerKey, mode } });
      if (!r.ok) toast.error(r.error);
      else toast.success(mode === "send" ? `Reminder sent to ${r.recipient}.` : "Recorded in the outbound log.");
      await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ["outbound-log"] })]);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <section className="space-y-4 rounded-md border bg-card p-4" aria-label="Reminder settings">
        <div>
          <h2 className="text-sm font-semibold">Sending mailbox</h2>
          {data.mailbox
            ? <p className="mt-1 break-all text-sm">{data.mailbox.email} <span className="text-muted-foreground">({data.mailbox.provider})</span></p>
            : <p className="mt-1 text-[13px] text-muted-foreground">No hospital mailbox is connected yet, so nothing is sent from here. Download the claim list, send it from your own mail and press Record as sent.</p>}
        </div>
        <fieldset disabled={!data.isAdmin} className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="auto-send">Send automatically</Label>
            <Switch id="auto-send" checked={form.autoSend} onCheckedChange={(v) => setForm({ ...form, autoSend: v })} />
          </div>
          <div>
            <Label>On these days (about 9:40 am)</Label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {DAYS.map((d) => {
                const on = form.sendDays.includes(d.n);
                return <Button key={d.n} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} className="h-8 px-2.5"
                  onClick={() => setForm({ ...form, sendDays: on ? form.sendDays.filter((x) => x !== d.n) : [...form.sendDays, d.n] })}>{d.label}</Button>;
              })}
            </div>
          </div>
          <div>
            <Label htmlFor="min-days">Include claims pending at least (days)</Label>
            <Input id="min-days" inputMode="numeric" value={form.minDays} onChange={(e) => setForm({ ...form, minDays: e.target.value })} className="w-24" />
          </div>
          <div>
            <Label htmlFor="cc-email">CC (optional)</Label>
            <Input id="cc-email" type="email" value={form.ccEmail} onChange={(e) => setForm({ ...form, ccEmail: e.target.value })} placeholder="insurance.head@hospital.in" />
          </div>
          <div>
            <Label>Message template</Label>
            <Select value={form.templateId} onValueChange={(v) => setForm({ ...form, templateId: v })}>
              <SelectTrigger aria-label="Message template"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={BUILT_IN}>Pending claims summary (built-in)</SelectItem>
                {templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}{t.hospital_id ? "" : " (platform)"}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={saveSettings} disabled={busy !== null}>Save settings</Button>
        </fieldset>
        {!data.isAdmin && <p className="text-[12px] text-muted-foreground">Only this hospital's administrators can change these settings or send from the hospital mailbox.</p>}
      </section>

      <section aria-label="Pending claims by payer" className="min-w-0">
        {data.batches.length === 0
          ? <EmptyState title="No reminders due" description={`No payer has claims pending for ${data.settings.minDays} days or more.`} />
          : <ul className="divide-y rounded-md border bg-card">
            {data.batches.map((b) => (
              <li key={b.payerKey} className="p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{b.payerName}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">{b.count} {b.count === 1 ? "claim" : "claims"} · {inr(b.total)} pending · oldest {b.oldestDays} days</p>
                    <p className="mt-0.5 break-all text-[13px]">{b.recipients.length ? <>To {b.contactName ? `${b.contactName} · ` : ""}{b.recipients.join(", ")}</> : <span className="text-destructive">No email contact saved for this payer</span>}</p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">{b.lastSentAt ? `Last reminder ${when(b.lastSentAt)}` : "No reminder sent yet"}{b.lastError ? ` · last attempt failed: ${b.lastError}` : ""}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setOpen(open === b.payerKey ? null : b.payerKey)} aria-expanded={open === b.payerKey}>{open === b.payerKey ? "Hide" : "Preview"}</Button>
                </div>
                {open === b.payerKey && (
                  <div className="mt-3 rounded-md border bg-muted/40 p-3 text-sm">
                    <p className="font-medium">{b.subject}</p>
                    <p className="mt-2 whitespace-pre-wrap">{b.body}</p>
                    {b.missing.length > 0 && <p className="mt-2 text-destructive">This template uses placeholders that bulk reminders cannot fill: {b.missing.map((m) => `{{${m}}}`).join(", ")}. Choose another template.</p>}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => download(b.payerKey)} disabled={busy !== null}>Download claim list</Button>
                  <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(`${b.subject}\n\n${b.body}`); toast.success("Message copied."); }}>Copy message</Button>
                  {data.mailbox && data.isAdmin && <Button size="sm" onClick={() => deliver(b.payerKey, "send")} disabled={busy !== null || b.doneToday || !b.recipients.length || b.missing.length > 0}>Send now</Button>}
                  <Button size="sm" variant="secondary" onClick={() => deliver(b.payerKey, "record")} disabled={busy !== null || b.doneToday || b.missing.length > 0}>Record as sent</Button>
                  {b.doneToday && <span className="self-center text-[12px] text-muted-foreground">Done for today</span>}
                </div>
              </li>
            ))}
          </ul>}
        {data.unassigned > 0 && <p className="mt-2 text-[13px] text-muted-foreground">{data.unassigned} pending claims have no TPA or insurer on the admission and are not in any list.</p>}
        <p className="mt-2 text-[12px] text-muted-foreground">Each payer gets at most one reminder a day. The claim list has claim numbers, dates and amounts only — no patient names.</p>
      </section>
    </div>
  );
}
