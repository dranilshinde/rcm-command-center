import { createFileRoute } from "@tanstack/react-router";
import { PlatformFleet } from "@/components/rcm/platform-fleet";
import { platformFleetQuery } from "@/lib/platform-admin.queries";
import { fleetFilters } from "@/lib/platform-admin";
export const Route = createFileRoute("/_authenticated/admin/fleet")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(platformFleetQuery(fleetFilters.parse({}))),
  head: () => ({
    meta: [
      { title: "Hospital Fleet — RCM Buddy" },
      {
        name: "description",
        content: "Search and manage hospital facilities and network adoption in RCM Buddy.",
      },
      { property: "og:title", content: "Hospital Fleet — RCM Buddy" },
      {
        property: "og:description",
        content: "Hospital network management and lifecycle oversight.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlatformFleet,
});
