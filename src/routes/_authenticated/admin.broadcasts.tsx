import { createFileRoute } from "@tanstack/react-router";
import { PlatformBroadcasts } from "@/components/rcm/platform-broadcasts";
import { broadcastHistoryQuery } from "@/lib/platform-admin.queries";
export const Route = createFileRoute("/_authenticated/admin/broadcasts")({
  loader: ({ context }) => context.queryClient.ensureQueryData(broadcastHistoryQuery(1)),
  head: () => ({
    meta: [
      { title: "Broadcasts & Marketing — RCM Buddy" },
      {
        name: "description",
        content:
          "Targeted hospital advisories and activation campaigns with in-app delivery and acknowledgement totals.",
      },
      { property: "og:title", content: "Broadcasts & Marketing — RCM Buddy" },
      {
        property: "og:description",
        content: "Network communications and hospital activation in RCM Buddy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlatformBroadcasts,
});
