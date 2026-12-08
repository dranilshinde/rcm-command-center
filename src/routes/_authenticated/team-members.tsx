import { createFileRoute, redirect } from "@tanstack/react-router";

// Merged into the unified Team administration page.
export const Route = createFileRoute("/_authenticated/team-members")({
  beforeLoad: () => { throw redirect({ to: "/team", search: { tab: "invite" }, statusCode: 301 }); },
});
