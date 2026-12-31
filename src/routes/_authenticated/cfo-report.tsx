import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EmptyState, PageHeader } from "@/components/rcm/app-shell";
import { CfoReportView } from "@/components/rcm/cfo-report";
import { SkeletonContainer } from "@/components/rcm/skeletons/skeleton-container";
import { CfoReportSkeleton } from "@/components/rcm/skeletons/cfo-report-skeleton";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIODS, cfoPeriod, type PeriodKey } from "@/lib/cfo-report-domain";
import { getCfoReport } from "@/lib/cfo-report.functions";
import { istToday } from "@/lib/payer-governance";
import { sessionQuery } from "@/lib/queries";
import { AGEING_BUCKETS } from "@/lib/rcm-definitions";

type Search = { hospital?: string; period?: string; from?: string; to?: string };
const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export const Route = createFileRoute("/_authenticated/cfo-report")({
  validateSearch: (raw: Record<string, unknown>): Search => {
    const hospital = text(raw["hospital"]), period = text(raw["period"]), from = text(raw["from"]), to = text(raw["to"]);
    return { ...(hospital && { hospital }), ...(period && { period }), ...(from && { from }), ...(to && { to }) };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(sessionQuery),
  head: () => ({ meta: [
    { title: "CFO Report Pack — RCM Buddy" },
    { name: "description", content: "Open AR, billed claims and collections as three separate cohorts, with an audit workbook and PDF." },
    { property: "og:title", content: "CFO Report Pack — RCM Buddy" },
    { property: "og:description", content: "Open AR, billed claims and collections as three separate cohorts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  errorComponent: ({ error }) => <EmptyState title="Could not load the CFO report" description={error instanceof Error ? error.message : "Please try again."} />,
  notFoundComponent: () => <EmptyState title="Report not found" />,
  component: CfoReportPage,
});

function CfoReportPage() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const set = (next: Search) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...next }), replace: true });
  const period: PeriodKey = search.period && search.period in PERIODS ? (search.period as PeriodKey) : "this_fy";
  const today = istToday();
  const range = period === "custom" ? { from: search.from ?? "", to: search.to ?? "" } : cfoPeriod(period, today);
  const hospitalId = session.hospitals.find((h) => h.id === search.hospital)?.id ?? (session.hospitals.length === 1 ? session.hospitals[0]?.id ?? "" : "");
  const datesOk = isDate(range.from) && isDate(range.to) && range.from <= range.to;
  const load = useServerFn(getCfoReport);
  const { data, error } = useQuery({
    queryKey: ["cfo-report", hospitalId, range.from, range.to], enabled: Boolean(hospitalId) && datesOk, staleTime: 60_000,
    queryFn: () => load({ data: { hospitalId, ...range } }),
  });

  return (
    <div>
      <div className="print:hidden">
        <PageHeader title="CFO Report Pack" description="Open AR, billed claims and collections, each measured on its own claims." />
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <Select value={hospitalId} onValueChange={(v) => set({ hospital: v })}>
            <SelectTrigger aria-label="Hospital" className="h-9 w-full sm:w-80"><SelectValue placeholder="Choose hospital" /></SelectTrigger>
            <SelectContent>{session.hospitals.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={period} onValueChange={(v) => set(v === "custom" ? { period: v, from: range.from, to: range.to } : { period: v })}>
            <SelectTrigger aria-label="Period" className="h-9 w-full sm:w-52"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(PERIODS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
          </Select>
          {period === "custom" && <>
            <Input aria-label="From date" type="date" className="h-9 w-40" value={range.from} max={range.to || undefined} onChange={(e) => set({ from: e.target.value })} />
            <Input aria-label="To date" type="date" className="h-9 w-40" value={range.to} min={range.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </>}
        </div>
      </div>
      {!hospitalId ? <EmptyState title="Choose a hospital to see its report" />
        : !datesOk ? <EmptyState title="Choose a start date and a later end date" />
        : error ? <div role="alert"><EmptyState title="Report unavailable" description={error.message} /></div>
        : <SkeletonContainer loading={!data} label="Preparing the report" skeleton={<CfoReportSkeleton hospital={session.hospitals.find((h) => h.id === hospitalId)?.name ?? ""} ageingRows={AGEING_BUCKETS.length} />}>
            {data && <CfoReportView pack={data} />}
          </SkeletonContainer>}
    </div>
  );
}
