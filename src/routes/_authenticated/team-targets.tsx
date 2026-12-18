import { createFileRoute } from "@tanstack/react-router";
import { TeamTargets } from "@/components/rcm/team-targets";

export const Route = createFileRoute("/_authenticated/team-targets")({
  head: () => ({ meta: [
    { title: "Team Targets vs Achievement — RCM Buddy" },
    { name: "description", content: "Monthly targets for each team member against cash collected, claims settled, recoveries, appeals and follow-ups." },
    { property: "og:title", content: "Team Targets vs Achievement — RCM Buddy" },
    { property: "og:description", content: "Set monthly targets and see who is achieved, on track or lagging." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: TeamTargets,
});
