import { useState } from "react";
import { ExternalLink, Hand, Truck } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip, errMsg, fmtDate } from "@/components/rcm/claims-ui";
import { getSubmissionProofLink } from "@/lib/field-submission.functions";
import { formatFileSize } from "@/lib/field-submission";

type Submission = {
  id: string;
  channel: string;
  acknowledgement_ref: string;
  received_by: string | null;
  courier_name: string | null;
  submitted_at: string;
  original_file_name: string;
  proof_size_bytes: number;
  notes: string | null;
};

export function SubmissionProofs({ submissions }: { submissions: Submission[] }) {
  const getLink = useServerFn(getSubmissionProofLink);
  const [busy, setBusy] = useState<string | null>(null);

  async function openProof(id: string) {
    setBusy(id);
    try {
      const { url } = await getLink({ data: { submissionId: id } });
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
          Submission & acknowledgement proof
        </h2>
        <Chip value="completed" label={`${submissions.length} verified`} />
      </div>
      <div className="space-y-4">
        {submissions.map((submission) => {
          const Icon = submission.channel === "courier" ? Truck : Hand;
          return (
            <article key={submission.id} className="rounded-md border border-border/70 p-3">
              <div className="flex items-start gap-3">
                <span className="rounded-md bg-primary/10 p-2 text-primary">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {submission.channel === "courier" ? "Courier / Speed Post" : "Hand delivery"}
                  </p>
                  <p className="tnum mt-0.5 break-words text-[13px]">
                    {submission.channel === "courier" ? "AWB" : "Inward"}:{" "}
                    {submission.acknowledgement_ref}
                  </p>
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    {submission.channel === "courier"
                      ? submission.courier_name
                      : `Received by ${submission.received_by}`}{" "}
                    · {new Date(submission.submitted_at).toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
              {submission.notes ? (
                <p className="mt-2 whitespace-pre-wrap text-[13px] text-muted-foreground">
                  {submission.notes}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === submission.id}
                  onClick={() => openProof(submission.id)}
                >
                  <ExternalLink />
                  {busy === submission.id ? "Opening…" : "View proof"}
                </Button>
                <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                  {submission.original_file_name} · {formatFileSize(submission.proof_size_bytes)} ·
                  saved {fmtDate(submission.submitted_at)}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
