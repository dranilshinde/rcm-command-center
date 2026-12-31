import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  FileText,
  FileUp,
  Hand,
  Search,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/rcm/app-shell";
import { Chip, ReadinessBadge, errMsg, fmtDate } from "@/components/rcm/claims-ui";
import { Bone, SkeletonContainer } from "@/components/rcm/skeletons/skeleton-container";
import { FieldClaimSkeleton, FieldQueueSkeleton } from "@/components/rcm/skeletons/field-submission-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { sessionQuery } from "@/lib/queries";
import { fieldClaimsQuery } from "@/lib/field-submission.queries";
import { recordFieldSubmission } from "@/lib/field-submission.functions";
import {
  FIELD_CHANNELS,
  FIELD_PROOF_BUCKET,
  currentLocalDateTime,
  fieldSubmissionSchema,
  formatFileSize,
  proofExtension,
  type FieldChannel,
} from "@/lib/field-submission";
import { prepareProof, type PreparedProof } from "@/lib/field-proof";
import { inr } from "@/lib/claims-domain";
import { submissionGate } from "@/lib/scheme-deficiency-domain";
import { cn } from "@/lib/utils";
import type { FilingCountdown } from "@/lib/timely-filing";

export const Route = createFileRoute("/_authenticated/field-submission")({
  validateSearch: (search: Record<string, unknown>) => ({
    claimId: typeof search["claimId"] === "string" ? search["claimId"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Field Submission & Proof — RCM Buddy" },
      {
        name: "description",
        content:
          "Record hand-delivered or couriered claims with inward or AWB details and private acknowledgement proof.",
      },
      { property: "og:title", content: "Field Submission & Proof — RCM Buddy" },
      {
        property: "og:description",
        content:
          "Mobile claim submission with inward references, courier AWB tracking and acknowledgement proof.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FieldSubmissionPage,
});

type ClaimRow = {
  id: string;
  claim_code: string;
  external_claim_no: string | null;
  status: string;
  claimed_amount: number;
  readiness_score: number;
  sla_due_at: string | null;
  filing: FilingCountdown;
  scheme_checklist: any;
  hospital_id: string;
  hospitals: { name: string } | null;
  patients: { full_name: string; uhid: string | null } | null;
  admissions: {
    ip_number: string | null;
    insurers: { name: string } | null;
    tpas: { name: string } | null;
  } | null;
};

type Success = { claimId: string; claimCode: string; acknowledgementRef: string };

function FieldSubmissionPage() {
  const searchParams = Route.useSearch();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.claimId ?? null);
  const [search, setSearch] = useState("");
  const [hospitalId, setHospitalId] = useState<string>("all");
  const [channel, setChannel] = useState<FieldChannel>("hand_delivery");
  const [form, setForm] = useState({
    reference: "",
    receiver: "",
    courier: "",
    submittedAt: currentLocalDateTime(),
    externalClaimNo: "",
    notes: "",
  });
  const [proof, setProof] = useState<PreparedProof | null>(null);
  const [proofBusy, setProofBusy] = useState(false);
  const [stage, setStage] = useState<"idle" | "uploading" | "saving">("idle");
  const [success, setSuccess] = useState<Success | null>(null);
  const queryClient = useQueryClient();
  const record = useServerFn(recordFieldSubmission);
  const canEdit = session.isSuperAdmin || session.permissions.includes("claims.EDIT");
  const { data, isFetching, isPlaceholderData, error } = useQuery(
    fieldClaimsQuery({
      ...(selectedId ? { claimId: selectedId } : {}),
      ...(search && !selectedId ? { search } : {}),
      ...(hospitalId !== "all" ? { hospitalId } : {}),
    }),
  );
  const rows = (data?.rows ?? []) as ClaimRow[];
  const loading = !error && (!data || (isPlaceholderData && rows.length === 0));
  const selected = rows.find((claim) => claim.id === selectedId) ?? null;
  const payer = selected
    ? `${selected.admissions?.insurers?.name ?? ""} ${selected.admissions?.tpas?.name ?? ""}`
    : "";
  const gate = selected
    ? submissionGate(selected.scheme_checklist, payer)
    : { blocked: false, missing: [] };

  useEffect(
    () => () => {
      if (proof) URL.revokeObjectURL(proof.previewUrl);
    },
    [proof],
  );

  function resetForAnother() {
    setSelectedId(null);
    setSuccess(null);
    setProof(null);
    setForm({
      reference: "",
      receiver: "",
      courier: "",
      submittedAt: currentLocalDateTime(),
      externalClaimNo: "",
      notes: "",
    });
  }

  async function chooseProof(file: File | undefined) {
    if (!file) return;
    setProofBusy(true);
    try {
      setProof(await prepareProof(file));
    } catch (cause) {
      toast.error(errMsg(cause));
    } finally {
      setProofBusy(false);
    }
  }

  async function complete(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !proof || stage !== "idle" || proofBusy) return;
    const id = crypto.randomUUID();
    const extension = proofExtension(proof.file.type);
    const parsed = fieldSubmissionSchema.safeParse({
      claimId: selected.id,
      channel,
      acknowledgementRef: form.reference,
      receivedBy: channel === "hand_delivery" ? form.receiver : null,
      courierName: channel === "courier" ? form.courier : null,
      submittedAt: new Date(form.submittedAt).toISOString(),
      externalClaimNo: form.externalClaimNo || null,
      notes: form.notes || null,
      proofPath: `${selected.hospital_id}/${selected.id}/${id}.${extension}`,
      originalFileName: proof.originalName,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the submission details.");
      return;
    }
    let uploadedPath: string | null = null;
    try {
      setStage("uploading");
      const { error: uploadError } = await supabase.storage
        .from(FIELD_PROOF_BUCKET)
        .upload(parsed.data.proofPath, proof.file, { contentType: proof.file.type, upsert: false });
      if (uploadError)
        throw new Error(
          uploadError.message.includes("row-level security")
            ? "You do not have permission to upload proof for this claim."
            : "The proof could not be uploaded. Check your connection and try again.",
        );
      uploadedPath = parsed.data.proofPath;
      setStage("saving");
      const result = await record({ data: parsed.data });
      setSuccess(result);
      setProof(null);
      queryClient.invalidateQueries({ queryKey: ["field-claims"] });
      queryClient.invalidateQueries({ queryKey: ["claims"] });
      queryClient.invalidateQueries({ queryKey: ["claim", selected.id] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["claim-stats"] });
      toast.success("Submission and acknowledgement proof saved");
    } catch (cause) {
      if (uploadedPath) await supabase.storage.from(FIELD_PROOF_BUCKET).remove([uploadedPath]);
      toast.error(errMsg(cause));
    } finally {
      setStage("idle");
    }
  }

  if (success) {
    return (
      <div className="mx-auto max-w-xl pt-6">
        <section className="rounded-xl border border-positive/40 bg-positive/5 p-6 text-center">
          <CheckCircle2 className="mx-auto size-12 text-positive" />
          <h1 className="mt-4 text-xl font-semibold">Submission completed</h1>
          <p className="mt-2 text-[14px] text-muted-foreground">
            {success.claimCode} is now Submitted. The claim team can view the acknowledgement proof.
          </p>
          <p className="tnum mt-4 rounded-md bg-card p-3 font-medium">
            Reference: {success.acknowledgementRef}
          </p>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <Button asChild variant="outline">
              <Link to="/claims/$claimId" params={{ claimId: success.claimId }}>
                View claim & proof
              </Link>
            </Button>
            <Button onClick={resetForAnother}>Submit another claim</Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Field submission"
        description="Hand-deliver or courier a claim, then save the stamped acknowledgement or dispatch proof."
      />
      {!canEdit ? (
        <p className="mb-4 rounded-md border border-warning/40 bg-warning/10 p-3 text-[13px]">
          Your role can view this queue but cannot complete submissions. Ask your hospital admin for
          claim edit access.
        </p>
      ) : null}

      {!selectedId ? (
        <>
          <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-12 pl-9 text-base"
                placeholder="Claim, patient, UHID or payer claim no."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search claims awaiting submission"
              />
            </div>
            {session.hospitals.length > 1 ? (
              <Select value={hospitalId} onValueChange={setHospitalId}>
                <SelectTrigger className="h-12 sm:w-56">
                  <Building2 />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All my hospitals</SelectItem>
                  {session.hospitals.map((hospital) => (
                    <SelectItem key={hospital.id} value={hospital.id}>
                      {hospital.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
          <div className="mb-3 flex items-center justify-between text-[13px] text-muted-foreground">
            <span>{loading ? <Bone className="h-3 w-36" /> : isFetching ? "Updating…" : `${data?.total ?? 0} awaiting submission`}</span>
            <Link to="/timely-filing" className="text-primary">Full filing watchlist</Link>
          </div>
          {error ? (
            <EmptyState title="Could not load the submission queue" description={errMsg(error)} />
          ) : (
            <SkeletonContainer loading={loading} label="Loading claims awaiting submission" skeleton={<FieldQueueSkeleton />}>
            {rows.length === 0 ? (
            <EmptyState
              title="No claims awaiting submission"
              description="Try another search, or prepare a claim from the Claims desk first."
            />
          ) : (
            <div className="space-y-3">
              {rows.map((claim) => {
                const claimPayer = `${claim.admissions?.insurers?.name ?? ""} ${claim.admissions?.tpas?.name ?? ""}`;
                const claimGate = submissionGate(claim.scheme_checklist, claimPayer);
                const overdue =
                  claim.sla_due_at && new Date(claim.sla_due_at).getTime() < Date.now();
                return (
                  <button
                    key={claim.id}
                    type="button"
                    className="w-full rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => {
                      setSelectedId(claim.id);
                      setForm((current) => ({
                        ...current,
                        externalClaimNo: claim.external_claim_no ?? "",
                      }));
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="tnum font-semibold text-primary">{claim.claim_code}</p>
                        <p className="mt-1 truncate font-medium">{claim.patients?.full_name}</p>
                        <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                          {claim.hospitals?.name} ·{" "}
                          {claim.admissions?.tpas?.name ??
                            claim.admissions?.insurers?.name ??
                            "Payer not set"}
                        </p>
                      </div>
                      <Chip value={claim.status} />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px]">
                      <span className="tnum font-medium">{inr(claim.claimed_amount)}</span>
                      <ReadinessBadge score={claim.readiness_score} compact />
                      <span className={cn("font-medium", ["critical", "overdue"].includes(claim.filing.state) && "text-risk")}>Submission target: {claim.filing.label}</span>
                      {claim.sla_due_at ? (
                        <span className={cn("tnum", overdue && "font-semibold text-risk")}>
                          {overdue ? "Overdue · " : "Due "}
                          {fmtDate(claim.sla_due_at)}
                        </span>
                      ) : null}
                    </div>
                    {claimGate.blocked ? (
                      <p className="mt-3 rounded-md border border-risk/30 bg-risk/5 px-2 py-1.5 text-[12px] text-risk">
                        Government checklist incomplete · {claimGate.missing.length} missing
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
            )}
            </SkeletonContainer>
          )}
        </>
      ) : selected ? (
        <form onSubmit={complete} className="animate-in fade-in-0 space-y-4 pb-8 duration-200 ease-out motion-reduce:animate-none">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setProof(null);
            }}
            className="flex min-h-11 items-center gap-2 text-[13px] font-medium text-primary"
          >
            <ArrowLeft className="size-4" />
            Change claim
          </button>
          <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="tnum text-lg font-semibold text-primary">{selected.claim_code}</p>
                <p className="mt-1 font-medium">{selected.patients?.full_name}</p>
              </div>
              <Chip value={selected.status} />
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {selected.hospitals?.name} ·{" "}
              {selected.admissions?.tpas?.name ??
                selected.admissions?.insurers?.name ??
                "Payer not set"}
            </p>
            <div className="mt-3 flex items-center gap-4 text-[13px]">
              <span className="tnum font-semibold">{inr(selected.claimed_amount)}</span>
              <ReadinessBadge score={selected.readiness_score} compact />
              <span className="text-sm">Submission target: {selected.filing.label}</span>
            </div>
          </section>

          {gate.blocked ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-destructive">
              <p className="font-semibold">Submission blocked — mandatory documents incomplete</p>
              <ul className="mt-2 max-h-40 list-disc overflow-auto pl-5 text-[13px]">
                {gate.missing.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <Link
                to="/claims/$claimId"
                params={{ claimId: selected.id }}
                className="mt-3 inline-block text-[13px] font-medium underline"
              >
                Complete the checklist on the claim
              </Link>
            </div>
          ) : null}

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">1. How was it submitted?</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["hand_delivery", "courier"] as FieldChannel[]).map((value) => {
                const Icon = value === "courier" ? Truck : Hand;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={channel === value}
                    onClick={() => setChannel(value)}
                    className={cn(
                      "flex min-h-20 flex-col items-center justify-center gap-1 rounded-lg border p-3 text-center text-[13px] font-medium",
                      channel === value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:bg-muted",
                    )}
                  >
                    <Icon className="size-6" />
                    {FIELD_CHANNELS[value].label}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <Label htmlFor="submission-reference">
                  {FIELD_CHANNELS[channel].referenceLabel} *
                </Label>
                <Input
                  id="submission-reference"
                  required
                  minLength={2}
                  maxLength={120}
                  className="mt-1 h-12 text-base"
                  value={form.reference}
                  onChange={(event) => setForm({ ...form, reference: event.target.value })}
                  placeholder={channel === "courier" ? "e.g. AWB78451290IN" : "e.g. INW-2026-1042"}
                />
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {FIELD_CHANNELS[channel].referenceHint}
                </p>
              </div>
              {channel === "hand_delivery" ? (
                <div>
                  <Label htmlFor="received-by">Received by / counter officer *</Label>
                  <Input
                    id="received-by"
                    required
                    minLength={2}
                    maxLength={160}
                    className="mt-1 h-12 text-base"
                    value={form.receiver}
                    onChange={(event) => setForm({ ...form, receiver: event.target.value })}
                    placeholder="Name or receiving desk"
                  />
                </div>
              ) : (
                <div>
                  <Label htmlFor="courier-name">Courier / postal service *</Label>
                  <Input
                    id="courier-name"
                    required
                    minLength={2}
                    maxLength={120}
                    className="mt-1 h-12 text-base"
                    value={form.courier}
                    onChange={(event) => setForm({ ...form, courier: event.target.value })}
                    placeholder="e.g. India Post Speed Post"
                  />
                </div>
              )}
              <div>
                <Label htmlFor="submitted-at">Submission date & time *</Label>
                <Input
                  id="submitted-at"
                  type="datetime-local"
                  required
                  className="mt-1 h-12 text-base"
                  value={form.submittedAt}
                  onChange={(event) => setForm({ ...form, submittedAt: event.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="field-external-claim">Payer claim no. (optional)</Label>
                <Input
                  id="field-external-claim"
                  maxLength={100}
                  className="mt-1 h-12 text-base"
                  value={form.externalClaimNo}
                  onChange={(event) => setForm({ ...form, externalClaimNo: event.target.value })}
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">2. Capture acknowledgement proof *</h2>
            <p className="mt-1 text-[12px] text-muted-foreground">
              Photograph the stamped inward receipt or courier slip, or choose a PDF. Images are
              reduced for faster mobile upload.
            </p>
            {proof ? (
              <div className="mt-3 rounded-lg border border-positive/40 bg-positive/5 p-3">
                {proof.file.type.startsWith("image/") ? (
                  <img
                    src={proof.previewUrl}
                    alt="Acknowledgement proof preview"
                    className="max-h-72 w-full rounded-md object-contain"
                  />
                ) : (
                  <div className="flex h-28 items-center justify-center rounded-md bg-muted">
                    <FileText className="mr-2 size-7" />
                    <span className="font-medium">PDF proof attached</span>
                  </div>
                )}
                <div className="mt-3 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{proof.originalName}</p>
                    <p className="text-[12px] text-muted-foreground">
                      {formatFileSize(proof.file.size)}
                      {proof.file.size < proof.originalSize
                        ? ` · reduced from ${formatFileSize(proof.originalSize)}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Remove proof"
                    onClick={() => setProof(null)}
                  >
                    <X />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-primary/50 bg-primary/5 p-3 text-center text-[13px] font-medium text-primary">
                  <Camera className="size-7" />
                  {proofBusy ? "Preparing…" : "Take photo"}
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    disabled={proofBusy}
                    aria-label="Take acknowledgement photo"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      void chooseProof(file);
                    }}
                  />
                </label>
                <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-center text-[13px] font-medium hover:bg-muted">
                  <FileUp className="size-7" />
                  Choose photo or PDF
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={proofBusy}
                    aria-label="Choose acknowledgement proof"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      void chooseProof(file);
                    }}
                  />
                </label>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <Label htmlFor="submission-notes">Counter notes (optional)</Label>
            <Textarea
              id="submission-notes"
              maxLength={2000}
              className="mt-1 min-h-20 text-base"
              placeholder="Desk reservations, missing originals, courier instructions…"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </section>

          <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-[12px] text-muted-foreground">
            <ShieldCheck className="mr-1 inline size-4 text-primary" />
            Completing this step marks the claim Submitted, closes its preparation task and
            preserves the proof in the claim timeline.
          </div>
          <Button
            type="submit"
            size="lg"
            className="h-14 w-full text-base"
            disabled={!canEdit || gate.blocked || !proof || proofBusy || stage !== "idle"}
          >
            {stage === "uploading"
              ? "Uploading proof…"
              : stage === "saving"
                ? "Completing submission…"
                : `Complete ${channel === "courier" ? "courier" : "hand-delivery"} submission`}
          </Button>
        </form>
      ) : isFetching ? (
        <SkeletonContainer loading label="Opening claim" skeleton={<FieldClaimSkeleton />} />
      ) : (
        <EmptyState
          title="This claim is no longer awaiting submission"
          description="It may already have been submitted by another team member."
          action={
            <Button variant="outline" onClick={() => setSelectedId(null)}>
              Back to queue
            </Button>
          }
        />
      )}
    </div>
  );
}
