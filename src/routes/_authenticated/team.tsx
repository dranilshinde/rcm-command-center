import { createFileRoute, Link } from "@tanstack/react-router";
import { rolesQuery, sessionQuery, usersQuery } from "@/lib/queries";
import { UsersPage } from "@/components/rcm/team/users";
import { TeamMembers } from "@/components/rcm/team/team-members";
import { Invitations } from "@/components/rcm/team/invitations";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "people", label: "People & access" },
  { key: "invite", label: "Invite staff" },
  { key: "invitations", label: "Invitations" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export const Route = createFileRoute("/_authenticated/team")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => {
    const t = search["tab"];
    return t === "invite" || t === "invitations" || t === "people" ? { tab: t } : {};
  },
  loader: ({ context }) => Promise.all([
    context.queryClient.ensureQueryData(usersQuery),
    context.queryClient.ensureQueryData(rolesQuery),
    context.queryClient.ensureQueryData(sessionQuery),
  ]),
  head: () => ({
    meta: [
      { title: "Team administration — RCM Buddy" },
      { name: "description", content: "One place to manage people, roles, hospital access, staff invites and admin invitations." },
      { property: "og:title", content: "Team administration — RCM Buddy" },
      { property: "og:description", content: "Manage people, roles, invites and invitations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error }) => <p className="text-[13px] text-risk">{error instanceof Error ? error.message : "Could not load team administration."}</p>,
  notFoundComponent: () => <p className="text-[13px]">Not found.</p>,
  component: TeamAdmin,
});

function TeamAdmin() {
  const tab = Route.useSearch().tab ?? "people";
  return (
    <div>
      <div className="mb-5 flex gap-1 border-b border-border" role="tablist" aria-label="Team administration">
        {TABS.map((t) => (
          <Link key={t.key} to="/team" search={{ tab: t.key }} role="tab" aria-selected={tab === t.key}
            className={cn("-mb-px border-b-2 px-3 py-2 text-[13px] font-medium",
              tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </div>
      {tab === "people" ? <UsersPage /> : tab === "invite" ? <TeamMembers /> : <Invitations />}
    </div>
  );
}
