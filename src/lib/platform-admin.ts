import { z } from "zod";

export const platformHome = (isSuperAdmin: boolean) =>
  isSuperAdmin ? ("/admin" as const) : ("/dashboard" as const);
export const fleetFilters = z.object({
  search: z.string().trim().max(120).default(""),
  state: z.string().trim().max(80).default(""),
  status: z.enum(["all", "active", "onboarding", "suspended", "inactive"]).default("all"),
  activity: z.enum(["all", "transacting", "dormant"]).default("all"),
  page: z.number().int().min(1).max(100000).default(1),
});
export const broadcastDraft = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(3).max(4000),
  kind: z.enum(["announcement", "activation"]),
  severity: z.enum(["info", "warning", "critical"]),
  target_state: z.string().trim().max(80).nullable(),
  target_group_id: z.string().uuid().nullable(),
  target_role: z.string().trim().min(2).max(80).nullable(),
  target_activity: z.enum(["all", "dormant"]),
});
export const pulseSchema = z.object({
  measured_at: z.string(),
  hospitals: z.number(),
  active: z.number(),
  onboarding: z.number(),
  suspended: z.number(),
  transacting: z.number(),
  users: z.number(),
  recent_users: z.number(),
  intake_24h: z.number(),
  imports_failed: z.number(),
  email_pending: z.number(),
  mailbox_errors: z.number(),
  mailbox_auto: z.number(),
  queries_overdue: z.number(),
  queries_6h: z.number(),
  receipts_unmatched: z.number(),
  recovery_open: z.number(),
  engine: z.object({ started_at: z.string(), finished_at: z.string().nullable() }).nullable(),
  schemes: z.array(
    z.object({ scheme: z.string(), open: z.number(), blocked: z.number(), ready: z.number() }),
  ),
});
export const fleetSchema = z.object({
  total: z.number(),
  rows: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      code: z.string(),
      rohini_id: z.string().nullable(),
      city: z.string().nullable(),
      state: z.string().nullable(),
      bed_count: z.number().nullable(),
      status: z.string(),
      group_name: z.string().nullable(),
      transacting: z.boolean(),
    }),
  ),
});
export const broadcastHistorySchema = z.object({
  total: z.number(),
  rows: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      body: z.string(),
      kind: z.string(),
      severity: z.string(),
      status: z.string(),
      target_state: z.string().nullable(),
      target_role: z.string().nullable(),
      target_activity: z.string(),
      created_at: z.string(),
      published_at: z.string().nullable(),
      delivered: z.number(),
      read: z.number(),
    }),
  ),
});
export const percentage = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;
