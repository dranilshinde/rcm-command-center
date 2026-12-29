import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import logo from "@/assets/rcm-buddy-logo.png.asset.json";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  KeyRound,
  Bell,
  Building2,
  ClipboardList,
  Database,
  Sparkles, Send, Sunrise,
  FileStack,
  Gauge,
  Target,
  HeartPulse,
  Hand,
  Landmark,
  LayoutGrid,
  LineChart,
  ListChecks,
  LogOut,
  Network,
  Receipt,
  ScrollText,
  Lock,
  Mail,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  Mic,
  Menu,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { sessionQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { isPageLocked, moduleForPath } from "@/lib/access";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { platformHome } from "@/lib/platform-admin";
import { HomeScreenShortcut } from "@/components/rcm/home-screen-shortcut";

type NavItem = { label: string; to?: string; icon: typeof Gauge; phase?: number };
type NavSection = { title: string; items: NavItem[] };

// Sidebar follows the eight post-discharge RCM stages a hospital works through.
const NAV: NavSection[] = [
  {
    title: "1 · Command centre",
    items: [
      { label: "Dashboard", to: "/dashboard", icon: Gauge },
      { label: "Morning Briefing", to: "/morning-briefing", icon: Sunrise },
      { label: "Work Queue", to: "/work-queue", icon: ListChecks },
      { label: "Team Targets", to: "/team-targets", icon: Target },
      { label: "Notifications", to: "/notifications", icon: Bell },
    ],
  },
  {
    title: "2 · Discharge & intake",
    items: [
      { label: "Discharge Handover", to: "/admissions", icon: HeartPulse },
      { label: "Patients", to: "/patients", icon: Users },
      { label: "Import Claims", to: "/imports", icon: Database },
    ],
  },
  {
    title: "3 · Claims & submission",
    items: [
      { label: "Claims", to: "/claims", icon: FileStack },
      { label: "Field Submission", to: "/field-submission", icon: Hand },
      { label: "Timely Filing", to: "/timely-filing", icon: HeartPulse },
      { label: "Email Review", to: "/email-review", icon: Mail },
    ],
  },
  {
    title: "4 · Queries & follow-up",
    items: [
      { label: "Payer Queries", to: "/queries", icon: HeartPulse },
      { label: "Payer Follow-ups", to: "/followups", icon: Activity },
      { label: "Escalations", to: "/escalations", icon: Bell },
      { label: "Communications", to: "/communications", icon: Send },
    ],
  },
  {
    title: "5 · Receivables",
    items: [
      { label: "AR Management", to: "/ar", icon: Wallet },
      { label: "Settlements", to: "/settlements", icon: Receipt },
    ],
  },
  {
    title: "6 · Reconciliation & recovery",
    items: [
      { label: "Reconciliation", to: "/reconciliation", icon: Landmark },
      { label: "Denials & Recovery", to: "/denials", icon: ShieldCheck },
    ],
  },
  {
    title: "7 · Leadership intelligence",
    items: [
      { label: "Executive Companion", to: "/action-plans", icon: Mic },
      { label: "CFO Report Pack", to: "/cfo-report", icon: LineChart },
      { label: "CXO Payer Dossier", to: "/payer-dossier", icon: ClipboardList },
    ],
  },
  {
    title: "8 · Network & administration",
    items: [
      { label: "Hospital Groups", to: "/hospital-groups", icon: Network },
      { label: "Hospitals", to: "/hospitals", icon: Building2 },
      { label: "Onboarding", to: "/onboarding", icon: ClipboardList },
      { label: "Payers & TPAs", to: "/payers", icon: LayoutGrid },
      { label: "Team Administration", to: "/team", icon: Users },
      { label: "Roles & Permissions", to: "/roles", icon: ShieldCheck },
      { label: "SLA & Reminder Rules", to: "/sla-rules", icon: ScrollText },
      { label: "Master Data", to: "/master-data", icon: Database },
{ label: "AI Prompt Library", to: "/ai-prompts", icon: Sparkles },
      { label: "Audit Log", to: "/audit", icon: ScrollText },
      { label: "Setup Workbook", to: "/setup-workbook", icon: ClipboardList },
      { label: "Settings", to: "/settings", icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigation: NavSection[] = session.isSuperAdmin
    ? [
        {
          title: "Platform command",
          items: [
            { label: "Operations Pulse", to: "/admin", icon: Gauge },
            { label: "Hospital Fleet", to: "/admin/fleet", icon: Building2 },
            { label: "Government Schemes", to: "/admin/government", icon: ShieldCheck },
            { label: "Platform Utilization", to: "/admin/utilization", icon: LineChart },
            { label: "Broadcasts & Marketing", to: "/admin/broadcasts", icon: Bell },
            { label: "Payer Accounts", to: "/admin/payer-access", icon: KeyRound },
          ],
        },
        {
          title: "Network administration",
          items: [
            { label: "Hospital Groups", to: "/hospital-groups", icon: Network },
            { label: "Onboarding", to: "/onboarding", icon: ClipboardList },
            { label: "Team Administration", to: "/team", icon: Users },
            { label: "Team Targets", to: "/team-targets", icon: Target },
            { label: "Roles & Permissions", to: "/roles", icon: ShieldCheck },
            { label: "SLA & Reminder Rules", to: "/sla-rules", icon: ScrollText },
            { label: "Master Data", to: "/master-data", icon: Database },
{ label: "AI Prompt Library", to: "/ai-prompts", icon: Sparkles },
            { label: "Communication Templates", to: "/communications", icon: Send },
            { label: "Audit Log", to: "/audit", icon: ScrollText },
            { label: "Setup Workbook", to: "/setup-workbook", icon: ClipboardList },
      { label: "Settings", to: "/settings", icon: Settings },
          ],
        },
      ]
    : NAV;

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const initials = (session.profile?.full_name || "U")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex print:hidden">
        <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4">
          <img src={logo.url} alt="RCM Buddy" className="h-11 w-11 object-contain" />
          <div className="leading-tight">
            <p className="text-[13px] font-semibold text-sidebar-accent-foreground">RCM Buddy</p>
            <p className="text-[10px] uppercase tracking-wider text-sidebar-foreground/60">
              {session.isSuperAdmin ? "Platform Management" : "Revenue Cycle OS"}
            </p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {navigation.map((section) => (
            <div key={section.title} className="mb-4">
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/45">
                {section.title}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  if (!item.to) {
                    return (
                      <li
                        key={item.label}
                        title={`Planned for phase ${item.phase}`}
                        className="flex cursor-not-allowed items-center gap-2 rounded px-2 py-1.5 text-[13px] text-sidebar-foreground/35"
                      >
                        <Icon className="h-4 w-4" />
                        <span className="flex-1 truncate">{item.label}</span>
                        <span className="rounded border border-sidebar-border px-1 text-[9px] uppercase tracking-wide">
                          P{item.phase}
                        </span>
                      </li>
                    );
                  }
                  const active =
                    pathname === item.to ||
                    (item.to !== "/admin" && pathname.startsWith(`${item.to}/`));
                  if (isPageLocked(item.to, session)) {
                    return (
                      <li key={item.label}>
                        <button
                          type="button"
                          onClick={() =>
                            toast.info(
                              `${item.label} is not part of your role. Ask your hospital admin for access.`,
                            )
                          }
                          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] text-sidebar-foreground/45 hover:bg-sidebar-accent"
                        >
                          <Icon className="h-4 w-4" />
                          <span className="flex-1 truncate">{item.label}</span>
                          <Lock className="h-3 w-3" />
                        </button>
                      </li>
                    );
                  }
                  return (
                    <li key={item.label}>
                      <Link
                        to={item.to}
                        className={cn(
                          "flex items-center gap-2 rounded px-2 py-1.5 text-[13px] transition-colors",
                          active
                            ? "bg-sidebar-primary text-sidebar-primary-foreground"
                            : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-accent text-[11px] font-semibold text-sidebar-accent-foreground">
              {initials}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[12px] font-medium text-sidebar-accent-foreground">
                {session.profile?.full_name}
              </p>
              <Link
                to="/welcome"
                className="block truncate text-[10px] text-sidebar-foreground/60 hover:underline"
              >
                {session.roles[0]?.name ?? "No role assigned"} · My setup
              </Link>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={signOut}
              aria-label="Sign out"
              className="rounded p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-4 backdropblur print:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open navigation"
                className="lg:hidden"
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="overflow-y-auto">
              <SheetTitle>RCM Buddy</SheetTitle>
              <nav className="mt-5 space-y-5">
                {navigation.map((section) => (
                  <div key={section.title}>
                    <p className="mb-2 text-[11px] font-semibold uppercase text-muted-foreground">
                      {section.title}
                    </p>
                    {section.items.map((item) =>
                      item.to ? (
                        <Link
                          key={item.label}
                          to={item.to}
                          onClick={() => setMobileOpen(false)}
                          className="flex items-center gap-2 rounded py-2 text-[13px]"
                        >
                          <item.icon className="h-4 w-4" />
                          {item.label}
                          {isPageLocked(item.to, session) ? <Lock className="h-3 w-3" /> : null}
                        </Link>
                      ) : null,
                    )}
                  </div>
                ))}
              </nav>
              <Button className="mt-5" variant="outline" onClick={signOut}>
                <LogOut />
                Sign out
              </Button>
            </SheetContent>
          </Sheet>
          <Link
            to={platformHome(session.isSuperAdmin)}
            className="flex items-center gap-2 lg:hidden"
          >
            <img src={logo.url} alt="RCM Buddy" className="h-8 w-8 object-contain" />
          </Link>
          {session.isSuperAdmin ? (
            <Link
              to="/admin/fleet"
              className="hidden items-center gap-2 text-[13px] text-muted-foreground md:flex"
            >
              <Search className="h-4 w-4" />
              Search hospital network
            </Link>
          ) : (
            <div className="relative hidden max-w-md flex-1 md:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                disabled
                placeholder="Global search arrives with claims in phase 2"
                className="h-9 w-full cursor-not-allowed rounded-md border border-input bg-muted/40 pl-8 pr-3 text-[13px] text-muted-foreground"
              />
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            <HomeScreenShortcut compact />
            <span className="hidden rounded border border-border bg-muted px-2 py-1 text-[11px] text-muted-foreground sm:inline">
              {session.hospitalTotal.toLocaleString("en-IN")} hospitals{" "}
              {session.isSuperAdmin ? "in network" : "in scope"}
            </span>
            <Link
              to={session.isSuperAdmin ? "/admin/broadcasts" : "/notifications"}
              className="rounded border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={session.isSuperAdmin ? "Platform broadcasts" : "Notifications"}
            >
              <Bell className="h-4 w-4" />
            </Link>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-5 md:px-6">
          {!session.isSuperAdmin && !session.profile?.onboarded_at && pathname !== "/welcome" ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-[13px]">
              <span>
                Welcome! Finish your setup — pick your department and team and see what your role
                can do.
              </span>
              <Link
                to="/welcome"
                className="rounded bg-primary px-3 py-1.5 text-[12px] font-medium text-primary-foreground"
              >
                Start setup
              </Link>
            </div>
          ) : null}
          {isPageLocked(pathname, session) ? (
            <div className="mx-auto mt-16 max-w-md rounded-lg border border-border bg-card p-6 text-center">
              <Lock className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
              <h1 className="text-[16px] font-semibold">This page is locked for your role</h1>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Your role does not include access to {moduleForPath(pathname)?.replace(/_/g, " ")}.
                Ask your hospital admin to change your role's rules.
              </p>
              <Link to="/welcome" className="mt-4 inline-block text-[13px] underline">
                See what your role can do
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "positive" | "warning" | "risk";
}) {
  const toneClass = {
    default: "text-foreground",
    positive: "text-positive",
    warning: "text-warning",
    risk: "text-risk",
  }[tone];
  return (
    <div className="rounded-lg border border-border bg-card p-3.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={cn("tnum mt-1.5 text-2xl font-semibold", toneClass)}>{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-card/60 p-10 text-center">
      <p className="text-sm font-medium">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function StatusChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "border-positive/40 bg-positive/10 text-positive",
    completed: "border-positive/40 bg-positive/10 text-positive",
    onboarding: "border-warning/50 bg-warning/10 text-warning",
    in_progress: "border-warning/50 bg-warning/10 text-warning",
    pending: "border-border bg-muted text-muted-foreground",
    suspended: "border-risk/40 bg-risk/10 text-risk",
    inactive: "border-border bg-muted text-muted-foreground",
    on_leave: "border-warning/50 bg-warning/10 text-warning",
  };
  return (
    <span
      className={cn(
        "inline-flex rounded border px-1.5 py-0.5 text-[11px] font-medium capitalize",
        map[status] ?? "border-border bg-muted text-muted-foreground",
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}
