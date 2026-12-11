import { createFileRoute } from "@tanstack/react-router";
import { PlatformPulse } from "@/components/rcm/platform-pulse";
import { platformPulseQuery } from "@/lib/platform-admin.queries";
export const Route = createFileRoute("/_authenticated/admin/utilization")({
  loader: ({ context }) => context.queryClient.ensureQueryData(platformPulseQuery),
  head: () => ({
    meta: [
      { title: "Platform Utilization — RCM Buddy" },
      {
        name: "description",
        content: "Recorded hospital adoption and user activity across the RCM Buddy network.",
      },
      { property: "og:title", content: "Platform Utilization — RCM Buddy" },
      {
        property: "og:description",
        content: "Measured hospital and account activity across RCM Buddy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <PlatformPulse view="utilization" />,
});
