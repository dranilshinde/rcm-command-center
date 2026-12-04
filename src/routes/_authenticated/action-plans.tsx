import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, MicOff, Wallet, ShieldCheck, Building2, Users, TrendingUp, ClipboardList } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/rcm/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExecutiveBriefing, speakBriefing } from "@/components/rcm/executive-briefing";
import { getActionPlan } from "@/lib/action-plan.functions";
import { sessionQuery } from "@/lib/queries";
export const Route = createFileRoute("/_authenticated/action-plans")({
  loader: ({ context }) => context.queryClient.ensureQueryData(sessionQuery),
  head: () => ({ meta: [
    { title: "Executive Companion — RCM Buddy" },
    { name: "description", content: "Evidence-based hospital executive briefings on claims, collections, department bottlenecks, operational risk and recovery ownership." },
    { property: "og:title", content: "Executive Companion — RCM Buddy" },
    { property: "og:description", content: "CEO and CFO claim intelligence, accountable next steps and financial trends from authorised hospital records." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ActionPlans,
});
const SHORTCUTS = [
  { icon: ClipboardList, label: "Hospital briefing", text: "Give me the hospital executive briefing and next action plan" },
  { icon: Wallet, label: "Collections", text: "How much payment received this month?" },
  { icon: ShieldCheck, label: "Risk radar", text: "Which claims have high denial risk and what should we do?" },
  { icon: Building2, label: "Departments", text: "Which department has the most pending queries?" },
  { icon: Users, label: "Owners & delays", text: "Who is responsible for pending claims and overdue tasks?" },
  { icon: TrendingUp, label: "Trends", text: "Compare collections and settlement trends this month" },
];
function ActionPlans() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const [hospitalId,setHospitalId] = useState(session.hospitals.length === 1 ? session.hospitals[0]?.id ?? "" : "");
  const [text,setText] = useState("");
  const [from,setFrom] = useState(""); const [to,setTo] = useState("");
  const [listening,setListening] = useState(false); const [voiceOk,setVoiceOk] = useState(false);
  const [voiceError,setVoiceError] = useState(""); const [readAloud,setReadAloud] = useState(false);
  const recRef = useRef<any>(null); const submitRef = useRef<(text: string) => void>(() => {});
  const run = useServerFn(getActionPlan);
  const m = useMutation({ mutationFn: (question: string) => run({ data: { text: question, hospitalId, ...(from && to ? { from,to } : {}) } }), onSuccess: r => { if (readAloud) speakBriefing(r.speech); } });
  const validScope = Boolean(hospitalId && (Boolean(from) === Boolean(to)) && (!from || from <= to));
  submitRef.current = question => { if (validScope && !m.isPending && question.trim().length >= 2) { setText(question); m.mutate(question); } };
  useEffect(() => {
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (SR) {
      const recognition = new SR(); recognition.lang = "en-IN"; recognition.interimResults = false;
      recognition.onresult = (e: any) => { const transcript = e.results?.[0]?.[0]?.transcript; if (transcript) submitRef.current(transcript); };
      recognition.onend = () => setListening(false);
      recognition.onerror = () => { setListening(false); setVoiceError("Voice input is unavailable. Check microphone permission or type your question."); };
      recRef.current = recognition; setVoiceOk(true);
    }
    return () => { recRef.current?.abort(); window.speechSynthesis?.cancel(); };
  },[]);
  const change = (setter: (s: string) => void, value: string) => { setter(value); m.reset(); window.speechSynthesis?.cancel(); };
  const toggleMic = () => {
    if (!recRef.current) return;
    setVoiceError("");
    if (listening) recRef.current.stop(); else { try { recRef.current.start(); setListening(true); } catch { setVoiceError("Microphone could not start. Type your question instead."); } }
  };
  return <div>
    <div className="print:hidden">
      <PageHeader title="Executive Companion" description="Collections · recovery priorities · accountable next steps" />
      <div className="mb-4 grid gap-3 border-y py-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_180px]">
        <div className="min-w-0"><label className="mb-1 block text-xs font-medium">Hospital</label><Select value={hospitalId} onValueChange={v => change(setHospitalId,v)} disabled={m.isPending || listening}><SelectTrigger aria-label="Hospital" className="w-full"><SelectValue placeholder="Choose hospital" /></SelectTrigger><SelectContent>{session.hospitals.map(h => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent></Select></div>
        <div><label htmlFor="brief-from" className="mb-1 block text-xs font-medium">Payment / cohort date from</label><Input id="brief-from" type="date" value={from} onChange={e => change(setFrom,e.target.value)} disabled={m.isPending || listening} /></div>
        <div><label htmlFor="brief-to" className="mb-1 block text-xs font-medium">Payment / cohort date to</label><Input id="brief-to" type="date" min={from} value={to} onChange={e => change(setTo,e.target.value)} disabled={m.isPending || listening} /></div>
      </div>
      <form className="mb-3 flex items-start gap-2" onSubmit={e => { e.preventDefault(); submitRef.current(text); }}>
        <Input aria-label="Ask RCM Buddy" value={text} onChange={e => setText(e.target.value)} maxLength={300} placeholder="Why is claim RCM-2026-000045 stuck?" disabled={m.isPending || listening} className="min-w-0 flex-1" />
        <Button type="button" size="icon" aria-label={listening ? "Stop listening" : "Speak question"} title={voiceOk ? "Speak question" : "Voice input needs a supported browser"} variant={listening ? "destructive" : "outline"} onClick={toggleMic} disabled={!voiceOk || !validScope || m.isPending}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</Button>
        <Button type="submit" size="icon" aria-label="Ask companion" title="Ask companion" disabled={!validScope || text.trim().length < 2 || m.isPending || listening}><ArrowUp className="h-4 w-4" /></Button>
      </form>
      <div className="mb-5 flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-xs"><Checkbox checked={readAloud} onCheckedChange={v => setReadAloud(v === true)} />Read replies aloud</label>{listening && <span className="text-xs text-primary" role="status">Listening…</span>}{m.isPending && <span className="text-xs text-muted-foreground" role="status">Preparing briefing…</span>}{Boolean(from) !== Boolean(to) && <span className="text-xs text-destructive">Select both dates, or clear both.</span>}</div>
      {voiceError && <p role="alert" className="mb-4 text-sm text-destructive">{voiceError}</p>}
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">{SHORTCUTS.map(s => <Button key={s.label} variant="outline" className="h-auto justify-start whitespace-normal py-3 text-left text-xs" disabled={!validScope || m.isPending || listening} onClick={() => submitRef.current(s.text)}><s.icon className="h-4 w-4 shrink-0" />{s.label}</Button>)}</div>
    </div>
    {m.error && <div role="alert"><EmptyState title="Briefing unavailable" description={m.error.message} /></div>}
    {m.isPending ? <EmptyState title="Preparing your executive briefing…" /> : m.data?.kind === "executive" ? <ExecutiveBriefing result={m.data} /> : m.data?.kind === "none" ? <EmptyState title="No supported answer" description={m.data.speech} /> : !m.error && <EmptyState title={hospitalId ? "No briefing selected" : "Choose a hospital"} />}
  </div>;
}
