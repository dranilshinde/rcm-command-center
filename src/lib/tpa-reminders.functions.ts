import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const payer = z.object({ hospitalId: z.string().uuid(), payerKey: z.string().regex(/^(tpa|ins):[0-9a-f-]{36}$/) });

export const getTpaReminders = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ hospitalId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => (await import("./tpa-reminders.server")).readReminders(context, data.hospitalId));

export const saveTpaReminderSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    hospitalId: z.string().uuid(), autoSend: z.boolean(), sendDays: z.array(z.number().int().min(1).max(7)).max(7),
    minDays: z.number().int().min(0).max(365), ccEmail: z.string().trim().max(320), templateId: z.string().uuid().nullable(),
  }).parse(d))
  .handler(async ({ context, data }) => (await import("./tpa-reminders.server")).saveReminderSettings(context, data));

export const getTpaReminderCsv = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => payer.parse(d))
  .handler(async ({ context, data }) => (await import("./tpa-reminders.server")).reminderCsv(context, data.hospitalId, data.payerKey));

export const sendTpaReminder = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => payer.extend({ mode: z.enum(["send", "record"]) }).parse(d))
  .handler(async ({ context, data }) => (await import("./tpa-reminders.server")).sendReminderNow(context, data));
