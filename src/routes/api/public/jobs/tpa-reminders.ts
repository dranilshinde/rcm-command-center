import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/tpa-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const secret = process.env["APP_USER_CONNECTION_KEY_SECRET"];
        if (!secret || !process.env["LOVABLE_API_KEY"]) return Response.json({ sent: 0, note: "email sending not activated" });
        const { runScheduledReminders } = await import("@/lib/tpa-reminders.server");
        return Response.json(await runScheduledReminders(secret));
      },
    },
  },
});
