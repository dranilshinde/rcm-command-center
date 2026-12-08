import { createFileRoute, redirect } from "@tanstack/react-router";

// Merged into the unified Team administration page.
export const Route = createFileRoute("/_authenticated/users")({
  beforeLoad: () => { throw redirect({ to: "/team", search: { tab: "people" }, statusCode: 301 }); },
});
