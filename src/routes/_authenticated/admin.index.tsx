import { createFileRoute } from "@tanstack/react-router";
import { PlatformPulse } from "@/components/rcm/platform-pulse";
import { platformPulseQuery } from "@/lib/platform-admin.queries";
export const Route = createFileRoute("/_authenticated/admin/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(platformPulseQuery),
  head: () => ({
    meta: [
      { title: "Platform Command Tower — RCM Buddy" },
      {
        name: "description",
        content:
          "Network operations, departmental exceptions and hospital adoption for RCM Buddy platform administrators.",
      },
      { property: "og:title", content: "Platform Command Tower — RCM Buddy" },
      {
        property: "og:description",
        content: "Central oversight of RCM Buddy hospital network operations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <PlatformPulse />,
});
