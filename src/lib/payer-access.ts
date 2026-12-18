// Rules for linking insurer/TPA sign-in accounts. Pure; shared by server and screen.
import { z } from "zod";

export const PAYER_ROLES = {
  adjudicator: "Adjudicator",
  medical_officer: "Medical officer",
  relationship_manager: "Relationship manager",
  finance: "Finance",
} as const;
export type PayerRole = keyof typeof PAYER_ROLES;
const ROLE_KEYS = Object.keys(PAYER_ROLES) as [PayerRole, ...PayerRole[]];

export const PAYER_STATUSES = ["active", "suspended", "revoked"] as const;
export type PayerStatus = (typeof PAYER_STATUSES)[number];
export const PAYER_STATUS_LABEL: Record<PayerStatus, string> = { active: "Active", suspended: "Suspended", revoked: "Revoked" };

/** Suspend and restore are reversible; a revoked account stays revoked. */
export function canChangeStatus(from: string, to: PayerStatus): boolean {
  if (from === to || from === "revoked") return false;
  return from === "active" || from === "suspended";
}

/** No hospitals picked means every hospital that holds an active contract with the payer. */
export function hospitalLimit(ids: readonly string[]): string[] | null {
  const unique = [...new Set(ids)];
  return unique.length ? unique : null;
}

const hospitalIds = z.array(z.string().uuid()).max(200);
export const payerInvite = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
  fullName: z.string().trim().min(2, "Enter the person's name").max(120),
  payerKind: z.enum(["tpa", "insurer"]),
  payerId: z.string().uuid("Choose an insurer or TPA"),
  payerRole: z.enum(ROLE_KEYS),
  hospitalIds,
  redirectTo: z.string().url(),
});
export const payerAccountChange = z.object({
  id: z.string().uuid(),
  status: z.enum(PAYER_STATUSES).optional(),
  payerRole: z.enum(ROLE_KEYS).optional(),
  hospitalIds: hospitalIds.optional(),
});

export type PayerAccount = {
  id: string;
  name: string;
  email: string;
  payerKind: "tpa" | "insurer";
  payerName: string;
  payerRole: string;
  status: string;
  hospitals: { id: string; name: string }[] | null;
  signedInBefore: boolean;
  createdAt: string;
};
