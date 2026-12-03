import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/mailbox-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const secret = process.env["APP_USER_CONNECTION_KEY_SECRET"];
        if (!secret || !process.env["LOVABLE_API_KEY"]) return Response.json({ ran: 0, note: "email reading not activated" });
        const { runScheduledMailboxSync } = await import("@/lib/email-intake.server");
        const results = await runScheduledMailboxSync(secret);
        return Response.json({ ran: results.length, failed: results.filter((r) => !r.ok).length });
      },
    },
  },
});
