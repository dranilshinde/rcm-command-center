import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Printer, Volume2 } from "lucide-react";
import { EmptyState, PageHeader, StatCard } from "@/components/rcm/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getActionPlan } from "@/lib/action-plan.functions";
import { CLAIM_STATUS_LABEL, inr, indianDate } from "@/lib/rcm-definitions";

export const Route = createFileRoute("/_authenticated/action-plans")({
  head: () => ({
    meta: [
      { title: "Action Plans — RCM Buddy" },
      { name: "description", content: "Ask by voice or text for a recovery report and action plan for any claim, TPA or insurer." },
      { property: "og:title", content: "Action Plans — RCM Buddy" },
      { property: "og:description", content: "Voice-driven recovery reports from your live claim data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ActionPlans,
});

type Result = Awaited<ReturnType<typeof getActionPlan>>;
const PR = { 1: "Do today", 2: "This week", 3: "Next" } as const;

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/₹/g, "rupees "));
  u.lang = "en-IN";
  window.speechSynthesis.speak(u);
}

function ActionPlans() {
  const run = useServerFn(getActionPlan);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);
  const recRef = useRef<any>(null);
  const m = useMutation({ mutationFn: (t: string) => run({ data: { text: t } }), onSuccess: (r) => speak(r.speech) });

  useEffect(() => {
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const r = new SR(); r.lang = "en-IN"; r.interimResults = false;
    r.onresult = (e: any) => { const t = e.results?.[0]?.[0]?.transcript ?? ""; setText(t); if (t) m.mutate(t); };
    r.onend = () => setListening(false);
    recRef.current = r; setVoiceOk(true);
    return () => r.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMic = () => {
    if (!recRef.current) return;
    if (listening) recRef.current.stop(); else { recRef.current.start(); setListening(true); }
  };
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (text.trim().length >= 2) m.mutate(text.trim()); };
  const r = m.data;

  return (
    <div>
      <div className="print:hidden">
        <PageHeader title="Action Plans" description="Say or type a claim number, TPA or insurer — for example “Action plan for Medi Assist” or “RCM-2026-000045”. Figures come straight from your claims." />
        <form onSubmit={submit} className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex">
          <Input aria-label="Ask for an action plan" value={text} onChange={(e) => setText(e.target.value)} placeholder="Action plan for Star Health" className="sm:flex-1" />
          <div className="flex gap-2">
            <Button type="button" variant={listening ? "destructive" : "outline"} onClick={toggleMic} disabled={!voiceOk} title={voiceOk ? "Speak" : "Voice needs Chrome or Edge"}>
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {listening ? "Stop" : "Speak"}
            </Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending ? "Building…" : "Generate"}</Button>
          </div>
        </form>
      </div>
      {m.error && <EmptyState title="Could not build the plan" description={(m.error as Error).message} />}
      {!r && !m.error && <EmptyState title="No plan yet" description="Ask for a claim, TPA or insurer to see its recovery report." />}
      {r?.kind === "none" && <EmptyState title="Nothing matched" description={r.speech} />}
      {r && r.kind !== "none" && <Report r={r} />}
    </div>
  );
}

function Report({ r }: { r: Exclude<Result, { kind: "none" }> }) {
  const steps = r.plan.steps;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{r.kind === "payer" ? `${r.payerType} action plan` : "Claim action plan"} · {indianDate(new Date())}</p>
          <h2 className="truncate text-xl font-semibold">{r.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{r.speech}</p>
        </div>
        <div className="flex shrink-0 gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={() => speak(r.speech)}><Volume2 className="h-4 w-4" /> Read aloud</Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print / PDF</Button>
        </div>
      </div>

      {r.kind === "payer" ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Outstanding" value={inr(r.plan.summary.blocked)} hint={`${r.plan.summary.claims} open claims`} />
          <StatCard label="Older than 90 days" value={inr(r.plan.summary.over90)} />
          <StatCard label="Open queries" value={String(r.plan.summary.openQueries)} hint={`${r.plan.summary.breaching} due in 24h`} />
          <StatCard label="High-value claims" value={String(r.plan.summary.highValue)} hint="₹2L and above" />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Outstanding" value={inr(r.plan.outstanding)} hint={`${r.plan.age} days`} />
          <StatCard label="Status" value={CLAIM_STATUS_LABEL[r.claim.status] ?? r.claim.status} />
          <StatCard label="Approved / Claimed" value={inr(r.claim.approved_amount)} hint={`of ${inr(r.claim.claimed_amount)}`} />
          <StatCard label="Patient" value={r.claim.patient ?? "—"} hint={`${r.claim.payer ?? "No payer"} · IP ${r.claim.ip_number ?? "—"}`} />
        </div>
      )}

      {r.kind === "claim" && (
        <section className="rounded-lg border bg-card p-4">
          <h3 className="mb-2 text-sm font-semibold">Why money is stuck</h3>
          <ul className="list-disc pl-5 text-sm">{r.plan.causes.map((c) => <li key={c}>{c}</li>)}</ul>
          <Link to="/claims/$claimId" params={{ claimId: r.claim.id }} className="mt-2 inline-block text-sm text-primary print:hidden">Open claim</Link>
        </section>
      )}

      <section className="rounded-lg border bg-card p-4">
        <h3 className="mb-3 text-sm font-semibold">Action plan</h3>
        {steps.length === 0 ? <p className="text-sm text-muted-foreground">No actions needed right now.</p> : (
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                <span className="mt-0.5 shrink-0 rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{PR[s.priority]}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="text-xs text-muted-foreground">{s.detail}</p>
                  {r.kind === "payer" && s.claims.length > 0 && <p className="mt-1 break-words font-mono text-xs">{s.claims.slice(0, 12).join(", ")}{s.claims.length > 12 ? ` +${s.claims.length - 12} more` : ""}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {r.kind === "payer" && r.plan.topClaims.length > 0 && (
        <section className="rounded-lg border bg-card p-4">
          <h3 className="mb-2 text-sm font-semibold">Largest outstanding claims</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Claim</th><th>Patient</th><th>Status</th><th className="text-right">Days</th><th className="text-right">Outstanding</th></tr></thead>
            <tbody>{r.plan.topClaims.map((c) => (
              <tr key={c.id} className="border-t"><td className="py-1 font-mono text-xs"><Link to="/claims/$claimId" params={{ claimId: c.id }}>{c.claim_code}</Link></td><td>{c.patient ?? "—"}</td><td>{CLAIM_STATUS_LABEL[c.status] ?? c.status}</td><td className="text-right">{c.age}</td><td className="text-right">{inr(c.outstanding)}</td></tr>
            ))}</tbody>
          </table>
        </section>
      )}

      <section className="rounded-lg border bg-card p-4">
        <h3 className="mb-2 text-sm font-semibold">Payer contacts (SPOC)</h3>
        {r.contacts.length === 0 ? <p className="text-sm text-muted-foreground">No active SPOC saved for this payer. Add one under Payers & TPAs.</p> : (
          <ul className="space-y-1 text-sm">{r.contacts.map((s, i) => <li key={i}>L{s.escalation_level} · <span className="font-medium">{s.name}</span>{s.designation ? `, ${s.designation}` : ""} — {s.phone ?? "no phone"} · {s.email ?? "no email"}</li>)}</ul>
        )}
      </section>
    </div>
  );
}
