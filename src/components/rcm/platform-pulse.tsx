import { Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Building2,
  FileCheck2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { PageHeader, StatCard } from "./app-shell";
import { platformPulseQuery } from "@/lib/platform-admin.queries";
import { percentage } from "@/lib/platform-admin";

export function PlatformPulse({
  view = "overview",
}: {
  view?: "overview" | "utilization" | "government";
}) {
  const { data: p, isFetching } = useSuspenseQuery(platformPulseQuery);
  const qc = useQueryClient();
  const blocked = p.schemes.reduce((n, s) => n + s.blocked, 0);
  const departments = [
    {
      name: "Intake & connectivity",
      icon: Mail,
      value: p.mailbox_errors + p.imports_failed,
      metric: "mailbox errors / failed imports",
      detail: `${p.email_pending} payer emails awaiting review · ${p.mailbox_auto} auto-sync settings`,
      to: "/admin/fleet" as const,
    },
    {
      name: "Government submissions",
      icon: FileCheck2,
      value: blocked,
      metric: "incomplete preparation checklists",
      detail: `${p.schemes.reduce((n, s) => n + s.ready, 0)} ready to submit`,
      to: "/admin/government" as const,
    },
    {
      name: "Query response desk",
      icon: Activity,
      value: p.queries_overdue,
      metric: "overdue recorded query deadlines",
      detail: `${p.queries_6h} due within the next 6 hours`,
      to: "/admin/broadcasts" as const,
    },
    {
      name: "Settlement & reconciliation",
      icon: Wallet,
      value: p.receipts_unmatched,
      metric: "bank credits labelled unmatched",
      detail: "Matching labels are not proof of unposted cash",
      to: "/admin/broadcasts" as const,
    },
    {
      name: "Denials & recovery",
      icon: ShieldCheck,
      value: p.recovery_open,
      metric: "open recovery records",
      detail: "Open, appealed and partially recovered",
      to: "/admin/broadcasts" as const,
    },
    {
      name: "Communications & adoption",
      icon: Bell,
      value: Math.max(0, p.hospitals - p.transacting),
      metric: "hospitals with no new claims in 30 days",
      detail: "Target an activation campaign to dormant facilities",
      to: "/admin/broadcasts" as const,
    },
  ];
  return (
    <div>
      <PageHeader
        title={
          view === "overview"
            ? "RCM Buddy · Platform Command Tower"
            : view === "government"
              ? "Government Schemes"
              : "Platform Utilization"
        }
        description={`Network-wide measurements · Updated ${new Date(p.measured_at).toLocaleString("en-IN")}`}
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => qc.invalidateQueries({ queryKey: ["platform-pulse"] })}
          >
            <RefreshCw className={isFetching ? "animate-spin" : ""} />
            Refresh
          </Button>
        }
      />
      {view === "overview" ? (
        <>
          <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 border-y border-border py-3 text-[12px]">
            <span className="font-semibold text-primary">PLATFORM OPERATIONS</span>
            <span>All hospitals · No patient records</span>
            <span className="ml-auto text-muted-foreground">
              Automation last completed:{" "}
              {p.engine?.finished_at
                ? new Date(p.engine.finished_at).toLocaleString("en-IN")
                : "No completed run recorded"}
            </span>
          </div>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Hospital network"
              value={p.hospitals.toLocaleString("en-IN")}
              hint={`${p.active} active · ${p.onboarding} onboarding · ${p.suspended} suspended`}
            />
            <StatCard
              label="Transacting hospitals"
              value={p.transacting}
              hint={`${percentage(p.transacting, p.hospitals)}% created claims in the last 30 days`}
              tone="positive"
            />
            <StatCard
              label="Claim intake · 24 hours"
              value={p.intake_24h.toLocaleString("en-IN")}
              hint="New records, not submission success"
            />
            <StatCard
              label="Query deadlines"
              value={p.queries_overdue}
              hint={`${p.queries_6h} more due within 6 hours`}
              tone={p.queries_overdue ? "risk" : "default"}
            />
          </section>
          <section className="mt-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">Departmental pulse</h2>
              <span className="text-[11px] text-muted-foreground">
                Recorded exceptions & workloads
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {departments.map((d) => (
                <div key={d.name} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center gap-2">
                    <d.icon className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold">{d.name}</h3>
                  </div>
                  <p className="tnum mt-4 text-3xl font-semibold">
                    {d.value.toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-[12px]">{d.metric}</p>
                  <p className="mt-2 min-h-8 text-[11px] text-muted-foreground">{d.detail}</p>
                  <Link
                    to={d.to}
                    className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-primary"
                  >
                    {d.to === "/admin/broadcasts" ? "Send an advisory" : "Review"}
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          </section>
          <section className="mt-7 border-t border-border pt-5">
            <h2 className="text-base font-semibold">Network interventions</h2>
            <div className="mt-3 divide-y divide-border text-[13px]">
              {[
                ["Government documents", blocked, "/admin/government"],
                ["Mailbox sync errors", p.mailbox_errors, "/admin/fleet"],
                ["Overdue query replies", p.queries_overdue, "/admin/broadcasts"],
              ].map(([label, value, to]) => (
                <div key={label} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 font-medium">{label}</span>
                  <span className="tnum text-muted-foreground">{value} recorded</span>
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      to={
                        to === "/admin/government"
                          ? "/admin/government"
                          : to === "/admin/fleet"
                            ? "/admin/fleet"
                            : "/admin/broadcasts"
                      }
                    >
                      Review
                      <ArrowUpRight />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : null}
      {view === "utilization" ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Hospitals" value={p.hospitals} />
            <StatCard label="30-day transacting" value={p.transacting} tone="positive" />
            <StatCard label="Active user accounts" value={p.users} />
            <StatCard label="30-day seen users" value={p.recent_users} />
          </section>
          <section className="mt-7 grid gap-8 border-y border-border py-6 md:grid-cols-2">
            {[
              {
                title: "Hospital adoption",
                part: p.transacting,
                total: p.hospitals,
                detail: "Hospitals with at least one newly created claim in 30 days.",
              },
              {
                title: "Account activity",
                part: p.recent_users,
                total: p.users,
                detail:
                  "Active accounts with a recorded last-active timestamp in 30 days; not session duration.",
              },
            ].map((m) => (
              <div key={m.title}>
                <h2 className="text-sm font-semibold">{m.title}</h2>
                <p className="tnum my-3 text-4xl font-semibold">{percentage(m.part, m.total)}%</p>
                <Progress value={percentage(m.part, m.total)} aria-label={m.title} />
                <p className="mt-3 text-[12px] text-muted-foreground">{m.detail}</p>
              </div>
            ))}
          </section>
          <p className="mt-5 text-[13px] text-muted-foreground">
            Page views, session duration, infrastructure uptime and delivery outside the app are not
            yet measured.
          </p>
          <Button asChild className="mt-5">
            <Link to="/admin/broadcasts">
              <Bell />
              Create activation campaign
            </Link>
          </Button>
        </>
      ) : null}
      {view === "government" ? (
        <section className="border-y border-border py-5">
          <div className="mb-5 flex items-start gap-3">
            <Building2 className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-sm font-semibold">AB-PMJAY · CGHS · ECHS</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Preparation counts cover Draft and Ready to submit records. Readiness uses the same
                required documents as the strict submission gate.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-3">Scheme</th>
                  <th>Open pipeline</th>
                  <th>Incomplete preparation</th>
                  <th>Ready to submit</th>
                </tr>
              </thead>
              <tbody>
                {["pmjay", "cghs", "echs"].map((s) => {
                  const row = p.schemes.find((x) => x.scheme === s);
                  return (
                    <tr key={s} className="border-b border-border">
                      <td className="py-4 font-semibold uppercase">
                        {s === "pmjay" ? "AB-PMJAY" : s}
                      </td>
                      <td>{row?.open ?? 0}</td>
                      <td className="text-risk">{row?.blocked ?? 0}</td>
                      <td className="text-positive">{row?.ready ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-5 text-[12px] text-muted-foreground">
            Hospital teams verify documents, answer payer queries and combine dossiers in their own
            claim workspace. Treasury stages and statutory interest are not yet tracked.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/admin/broadcasts">
              <Bell />
              Send scheme advisory
            </Link>
          </Button>
        </section>
      ) : null}
    </div>
  );
}
