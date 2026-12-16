import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/rcm/app-shell";
import { errMsg } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { PROMPT_FEATURES, resolvePrompt, type PromptFeature, type PromptRow } from "@/lib/ai-prompts";
import { listPromptSettings, savePromptSetting } from "@/lib/ai-prompts.functions";
import { sessionQuery } from "@/lib/queries";

const promptsQuery = (hospitalId: string | null) => queryOptions({ queryKey: ["ai-prompts", hospitalId], queryFn: () => listPromptSettings({ data: { hospitalId } }) });

export const Route = createFileRoute("/_authenticated/ai-prompts")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "AI Prompt Library — RCM Buddy" },
      { name: "description", content: "Set the house style and banned phrases for AI-drafted appeal, dispute and scheme reply letters." },
      { property: "og:title", content: "AI Prompt Library — RCM Buddy" },
      { property: "og:description", content: "House style and banned phrases for AI-drafted letters." },
    ],
  }),
  component: AiPrompts,
});

const PLATFORM = "platform";

function AiPrompts() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const hospitals = session.hospitals as { id: string; name: string }[];
  const [scope, setScope] = useState<string>(session.isSuperAdmin ? PLATFORM : (hospitals[0]?.id ?? PLATFORM));
  const hospitalId = scope === PLATFORM ? null : scope;
  const { data, error } = useQuery(promptsQuery(hospitalId));
  if (error) return <EmptyState title="Could not load the prompt library" description={(error as Error).message} />;
  return (
    <div>
      <PageHeader title="AI Prompt Library" description="Set how AI-drafted letters should sound. Privacy masking and the rule against invented facts, figures or policy clauses are fixed and cannot be changed here." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Label>Settings for</Label>
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger className="h-9 w-auto min-w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={PLATFORM}>Platform default (all hospitals)</SelectItem>
            {hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-[12px] text-muted-foreground">{hospitalId ? "A hospital's own setting replaces the platform default for that letter." : "Only Super Admins can change the platform default."}</span>
      </div>
      {!data ? <p className="text-[13px] text-muted-foreground">Loading…</p> : (
        <div className="grid gap-4 lg:grid-cols-3">
          {(Object.keys(PROMPT_FEATURES) as PromptFeature[]).map((f) => <PromptCard key={`${scope}-${f}`} feature={f} hospitalId={hospitalId} rows={data as PromptRow[]} canEditPlatform={session.isSuperAdmin} />)}
        </div>
      )}
    </div>
  );
}

function PromptCard({ feature, hospitalId, rows, canEditPlatform }: { feature: PromptFeature; hospitalId: string | null; rows: PromptRow[]; canEditPlatform: boolean }) {
  const own = rows.find((r) => r.feature_key === feature && r.hospital_id === hospitalId);
  const inherited = resolvePrompt(rows, feature, hospitalId);
  const [style, setStyle] = useState(own?.house_style ?? "");
  const [banned, setBanned] = useState((own?.banned_phrases ?? []).join("\n"));
  const [active, setActive] = useState(own?.is_active ?? inherited.active);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setStyle(own?.house_style ?? ""); setBanned((own?.banned_phrases ?? []).join("\n")); setActive(own?.is_active ?? inherited.active); }, [own?.house_style, own?.is_active, (own?.banned_phrases ?? []).join("|")]);
  const save = useServerFn(savePromptSetting);
  const qc = useQueryClient();
  const readOnly = hospitalId === null && !canEditPlatform;

  async function go() {
    setBusy(true);
    try {
      const r = await save({ data: { hospitalId, feature, houseStyle: style, banned: banned.split("\n"), active } });
      if (!r.ok) { toast.error(r.error); return; }
      await qc.invalidateQueries({ queryKey: ["ai-prompts"] });
      toast.success("Saved. New drafts will use this.");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <section className="rounded-md border bg-card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{PROMPT_FEATURES[feature]}</h2>
        <label className="flex items-center gap-2 text-[12px] text-muted-foreground">{active ? "On" : "Off"}<Switch checked={active} disabled={readOnly} onCheckedChange={setActive} aria-label={`${PROMPT_FEATURES[feature]} drafting`} /></label>
      </div>
      <p className="mb-2 text-[12px] text-muted-foreground">{own ? "Using the setting saved here." : inherited.source === "platform" ? "Not set here — currently using the platform default." : "Not set — currently using the built-in wording."}</p>
      <Label>House style</Label>
      <Textarea rows={6} value={style} disabled={readOnly} onChange={(e) => setStyle(e.target.value)} maxLength={4000} placeholder="e.g. Firm but courteous. Address the Claims Manager. Close with the insurance desk phone extension." />
      <Label className="mt-2 block">Banned phrases (one per line)</Label>
      <Textarea rows={4} value={banned} disabled={readOnly} onChange={(e) => setBanned(e.target.value)} placeholder={"I hope this finds you well\nWe apologize for the inconvenience"} />
      <Button className="mt-3" size="sm" onClick={go} disabled={busy || readOnly}>{busy ? "Saving…" : "Save"}</Button>
    </section>
  );
}
