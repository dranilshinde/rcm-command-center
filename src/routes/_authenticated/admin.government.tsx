import { createFileRoute } from "@tanstack/react-router";
import { PlatformPulse } from "@/components/rcm/platform-pulse";
import { platformPulseQuery } from "@/lib/platform-admin.queries";
export const Route = createFileRoute("/_authenticated/admin/government")({
  loader: ({ context }) => context.queryClient.ensureQueryData(platformPulseQuery),
  head: () => ({
    meta: [
      { title: "Government Scheme Oversight — RCM Buddy" },
      {
        name: "description",
        content: "Network-level PMJAY, CGHS and ECHS preparation and document readiness.",
      },
      { property: "og:title", content: "Government Scheme Oversight — RCM Buddy" },
      {
        property: "og:description",
        content: "Government scheme submission readiness across hospitals.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <PlatformPulse view="government" />,
});
