import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Target } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader, StatCard } from "@/components/rcm/app-shell";
import { Chip, DataTable, errMsg, td, tr } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inr } from "@/lib/claims-domain";
import { sessionQuery } from "@/lib/queries";
import { CREDIT_LABEL, METRICS, PACE_LABEL, addDays, mondayOf, type Credit, type MetricKey, type Numbers, type PaceState } from "@/lib/team-targets";
import { copyLastMonthTargets, getTeamTargets, saveTeamTarget } from "@/lib/team-targets.functions";

const PACE_CHIP: Record<PaceState, string> = { none: "cancelled", achieved: "completed", on_track: "in_progress", lagging: "denied" };
const PACE_TEXT: Record<PaceState, string> = { none: "text-muted-foreground", achieved: "text-positive", on_track: "text-foreground", lagging: "text-risk" };
const show = (key: MetricKey, v: number) => (METRICS.find((m) => m.key === key)?.money ? inr(v) : v.toLocaleString("en-IN"));
const delta = (key: MetricKey, d: number) => (d === 0 ? "same as last week" : `${d > 0 ? "▲" : "▼"} ${show(key, Math.abs(d))} vs last week`);
const istMonth = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 7);
function monthChoices() {
  const [y, m] = istMonth().split("-").map(Number);
  return Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1 + 1 - i, 1));
    return { value: d.toISOString().slice(0, 7), label: d.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) };
  });
}
const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
function weekChoices() {
  const monday = mondayOf(new Date(Date.now() + 19_800_000).toISOString().slice(0, 10));
  return Array.from({ length: 13 }, (_, i) => {
    const start = addDays(monday, -7 * i);
    return { value: start, label: `${i === 0 ? "This week" : i === 1 ? "Last week" : "Week"} · ${fmtDay(start)} – ${fmtDay(addDays(start, 6))}` };
  });
}
type Row = Awaited<ReturnType<typeof getTeamTargets>>["rows"][number];

export function TeamTargets() {
  const qc = useQueryClient();
  const { data: session } = useQuery(sessionQuery);
  const hospitals = ((session as any)?.hospitals ?? []) as { id: string; name: string }[];
  const [picked, setPicked] = useState("");
  const [month, setMonth] = useState(istMonth);
  const weeks = weekChoices();
  const [period, setPeriod] = useState<"month" | "week">("month");
  const [week, setWeek] = useState(weeks[0]?.value ?? "");
  const [credit, setCredit] = useState<Credit>("recorder");
  const weekly = period === "week";
  const start = weekly ? week : month;
  const [editing, setEditing] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const hospitalId = picked || hospitals[0]?.id || "";
  const load = useServerFn(getTeamTargets);
  const copy = useServerFn(copyLastMonthTargets);
  const { data, error, isFetching } = useQuery({ queryKey: ["team-targets", hospitalId, period, start, credit], queryFn: () => load({ data: { hospitalId, period, start, credit } }), enabled: !!hospitalId && !!start });
  const months = monthChoices();

  async function copyLast() {
    setBusy(true);
    try {
      const res = await copy({ data: { hospitalId, month } });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(res.copied ? `Copied targets for ${res.copied} ${res.copied === 1 ? "person" : "people"}` : "Nothing to copy — last month has no targets, or everyone already has one");
      await qc.invalidateQueries({ queryKey: ["team-targets"] });
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  const p = data?.progress;
  const cash = data ? { t: data.totals.targets.cash, a: data.totals.achieved.cash } : null;
  const uncredited = data ? METRICS.filter((m) => data.uncredited[m.key] > 0) : [];

  return (
    <div>
      <PageHeader title="Team Targets vs Achievement" description="Monthly targets and a weekly scorecard for each person, measured against the work recorded in RCM Buddy." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select value={hospitalId} onValueChange={setPicked}>
          <SelectTrigger className="h-9 w-full sm:w-72" aria-label="Hospital"><SelectValue placeholder="Choose hospital" /></SelectTrigger>
          <SelectContent>{hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={period} onValueChange={(v) => setPeriod(v as "month" | "week")}>
          <SelectTrigger className="h-9 w-full sm:w-44" aria-label="View"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="month">Monthly targets</SelectItem><SelectItem value="week">Weekly scorecard</SelectItem></SelectContent>
        </Select>
        {weekly ? (
          <Select value={week} onValueChange={setWeek}>
            <SelectTrigger className="h-9 w-full sm:w-64" aria-label="Week"><SelectValue /></SelectTrigger>
            <SelectContent>{weeks.map((w) => <SelectItem key={w.value} value={w.value}>{w.label}</SelectItem>)}</SelectContent>
          </Select>
        ) : (
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="h-9 w-full sm:w-48" aria-label="Month"><SelectValue /></SelectTrigger>
            <SelectContent>{months.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
          </Select>
        )}
        <Select value={credit} onValueChange={(v) => setCredit(v as Credit)}>
          <SelectTrigger className="h-9 w-full sm:w-52" aria-label="Credit"><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(CREDIT_LABEL) as Credit[]).map((c) => <SelectItem key={c} value={c}>Credit: {CREDIT_LABEL[c]}</SelectItem>)}</SelectContent>
        </Select>
        {data?.canEdit && !weekly ? <Button size="sm" variant="outline" disabled={busy} onClick={copyLast}><Copy className="mr-1.5 h-3.5 w-3.5" />Copy last month's targets</Button> : null}
        <span className="text-[12px] text-muted-foreground">{isFetching ? "Loading…" : ""}</span>
      </div>

      {error ? <EmptyState title="Could not load targets" description={(error as Error).message} />
        : !hospitalId ? <EmptyState title="No hospital is available in your access" />
        : !data ? <EmptyState title="Preparing targets and achievement…" /> : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label={data.seesTeam ? "Team cash collected" : "My cash collected"} value={inr(cash?.a)} hint={cash?.t ? `${Math.round(((cash.a ?? 0) / cash.t) * 100)}% of ${inr(cash.t)} ${weekly ? "weekly share" : "target"}` : "No cash target set"} />
            <StatCard label={weekly ? "Week elapsed" : "Month elapsed"} value={`${Math.round((p?.share ?? 0) * 100)}%`} hint={p?.daysLeft ? `${p.daysLeft} of ${p.days} days left` : p?.share ? (weekly ? "Week closed" : "Month closed") : "Not started"} />
            <StatCard label="Achieved / on track" value={`${data.counts.achieved} / ${data.counts.onTrack}`} tone="positive" hint="People meeting or keeping pace" />
            <StatCard label="Lagging" value={data.counts.lagging} tone={data.counts.lagging ? "risk" : "default"} hint={`${data.counts.none} without a target`} />
          </div>
          <p className="mb-2 text-[12px] text-muted-foreground">
            {credit === "owner"
              ? "Work is credited to the person each claim is assigned to, whoever recorded it: payments by payment date, settlements, recoveries, appeals and follow-ups on their claims."
              : "Work is credited to the person who recorded it: payments by payment date, claims they marked settled, recoveries and appeals they entered, and follow-ups they logged."}
            {weekly ? " A week runs Monday to Sunday and is measured against 7 days' share of that month's target; the small figure compares with the week before." : " On track means at or ahead of the share of the month that has passed."}
            {data.seesTeam ? "" : " You see only your own line; your hospital's administrators see the team."}
          </p>
          {uncredited.length ? (
            <p className="mb-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
              {credit === "owner" ? "On claims with no owner assigned: " : "Not credited to anyone (imported or recorded without a named person): "}{uncredited.map((m) => `${m.label} ${show(m.key, data.uncredited[m.key])}`).join(" · ")}
            </p>
          ) : null}
          {!data.rows.length ? <EmptyState title="No team members found for this hospital" description="People appear here once they have a role at this hospital, a target, or recorded work in this period." /> : (
            <DataTable head={[...(data.seesTeam ? ["#"] : []), "Person", ...METRICS.map((m) => m.label), "Pace", ...(data.canEdit && !weekly ? [""] : [])]}>
              {data.rows.map((r, i) => (
                <tr key={r.userId} className={tr}>
                  {data.seesTeam ? <td className={`${td} tnum text-muted-foreground`}>{i + 1}</td> : null}
                  <td className={td}><div className="max-w-44 truncate font-medium">{r.name}</div>{r.title ? <div className="max-w-44 truncate text-[11px] text-muted-foreground">{r.title}</div> : null}</td>
                  {r.metrics.map((m) => (
                    <td key={m.key} className={`${td} tnum whitespace-nowrap`}>
                      <div className={PACE_TEXT[m.state]}>{show(m.key, r.achieved[m.key])}{m.pct !== null ? <span className="ml-1 text-[11px]">{m.pct}%</span> : null}</div>
                      <div className="text-[11px] text-muted-foreground">{m.state === "none" ? "no target" : `of ${show(m.key, r.targets[m.key])}`}{r.previous ? ` · ${delta(m.key, r.achieved[m.key] - r.previous[m.key])}` : ""}</div>
                    </td>
                  ))}
                  <td className={td}><Chip value={PACE_CHIP[r.state]} label={r.score !== null ? `${PACE_LABEL[r.state]} · ${r.score}%` : PACE_LABEL[r.state]} /></td>
                  {data.canEdit && !weekly ? <td className={`${td} text-right`}><Button size="sm" variant="outline" onClick={() => setEditing(r)}><Target className="mr-1.5 h-3.5 w-3.5" />{r.hasTarget ? "Edit targets" : "Set targets"}</Button></td> : null}
                </tr>
              ))}
            </DataTable>
          )}
        </>
      )}
      {editing ? <TargetDialog key={editing.userId} row={editing} hospitalId={hospitalId} month={month} monthLabel={months.find((m) => m.value === month)?.label ?? month} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function TargetDialog({ row, hospitalId, month, monthLabel, onClose }: { row: Row; hospitalId: string; month: string; monthLabel: string; onClose: () => void }) {
  const qc = useQueryClient();
  const save = useServerFn(saveTeamTarget);
  const [form, setForm] = useState<Record<MetricKey, string>>(() => Object.fromEntries(METRICS.map((m) => [m.key, String(row.targets[m.key])])) as Record<MetricKey, string>);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const values = {} as Numbers;
    for (const m of METRICS) {
      const n = Number(form[m.key].trim() === "" ? 0 : form[m.key]);
      if (!Number.isFinite(n) || n < 0 || (!m.money && !Number.isInteger(n))) { toast.error(`${m.label}: enter ${m.money ? "an amount in rupees" : "a whole number"}, or 0 for no target.`); return; }
      values[m.key] = n;
    }
    setBusy(true);
    try {
      const res = await save({ data: { hospitalId, month, userId: row.userId, ...values } });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(`Targets saved for ${row.name}`);
      await qc.invalidateQueries({ queryKey: ["team-targets"] });
      onClose();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Targets for {row.name}</DialogTitle>
          <DialogDescription>{monthLabel}. Leave a target at 0 if it does not apply to this person.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {METRICS.map((m) => (
            <div key={m.key}>
              <Label htmlFor={`target-${m.key}`}>{m.label}{m.money ? " (₹)" : ""}</Label>
              <Input id={`target-${m.key}`} inputMode="numeric" value={form[m.key]} onChange={(e) => setForm({ ...form, [m.key]: e.target.value })} />
              <p className="mt-0.5 text-[11px] text-muted-foreground">So far: {show(m.key, row.achieved[m.key])}</p>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={submit}>{busy ? "Saving…" : "Save targets"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
