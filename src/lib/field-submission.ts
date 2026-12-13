import { z } from "zod";

export const FIELD_PROOF_BUCKET = "claim-submission-proofs";
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export const PROOF_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const FIELD_CHANNELS = {
  hand_delivery: {
    label: "Hand delivery",
    shortLabel: "Runner / counter",
    referenceLabel: "Inward / acknowledgement no.",
    referenceHint: "Enter the stamped inward, docket or receipt number.",
  },
  courier: {
    label: "Courier / Speed Post",
    shortLabel: "Courier dispatch",
    referenceLabel: "AWB / tracking no.",
    referenceHint: "Enter the tracking number printed on the courier receipt.",
  },
} as const;

export type FieldChannel = keyof typeof FIELD_CHANNELS;

export const fieldSubmissionSchema = z
  .object({
    claimId: z.string().uuid(),
    channel: z.enum(["hand_delivery", "courier"]),
    acknowledgementRef: z.string().trim().min(2, "Enter the inward or AWB reference.").max(120),
    receivedBy: z.string().trim().max(160).nullable(),
    courierName: z.string().trim().max(120).nullable(),
    submittedAt: z.string().datetime(),
    externalClaimNo: z.string().trim().max(100).nullable(),
    notes: z.string().trim().max(2000).nullable(),
    proofPath: z
      .string()
      .regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf)$/),
    originalFileName: z.string().min(1).max(255),
  })
  .superRefine((value, ctx) => {
    if (value.channel === "hand_delivery" && (value.receivedBy?.length ?? 0) < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["receivedBy"],
        message: "Enter who received the hand-delivered claim.",
      });
    }
    if (value.channel === "courier" && (value.courierName?.length ?? 0) < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["courierName"],
        message: "Enter the courier or postal service.",
      });
    }
  });

export type FieldSubmissionInput = z.infer<typeof fieldSubmissionSchema>;

export function proofExtension(mimeType: string) {
  return (
    (
      {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "application/pdf": "pdf",
      } as Record<string, string>
    )[mimeType] ?? ""
  );
}

export function proofFileError(file: { type: string; size: number }) {
  if (!PROOF_MIME_TYPES.includes(file.type as (typeof PROOF_MIME_TYPES)[number]))
    return "Choose a JPG, PNG, WebP image or a PDF.";
  if (file.size <= 0) return "This file is empty. Choose another proof.";
  if (file.size > MAX_SOURCE_BYTES)
    return "This file is over 20 MB. Choose a smaller photo or PDF.";
  if (file.type === "application/pdf" && file.size > MAX_PROOF_BYTES)
    return "PDF proof must be 10 MB or smaller.";
  return null;
}

export function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function currentLocalDateTime() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
