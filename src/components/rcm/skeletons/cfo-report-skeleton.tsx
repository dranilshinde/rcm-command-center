import { DataTable, td, tr } from "@/components/rcm/claims-ui";
import { HIGH_TICKET } from "@/lib/cfo-report-domain";
import { inr } from "@/lib/rcm-definitions";
import { Bone, Line, StatSkeleton } from "./skeleton-container";

const COHORTS = [
  { title: "1 · Live AR", basis: "Everything still owed today. The period does not change this.", cards: ["Open AR", "Over 90 days", `Claims above ${inr(HIGH_TICKET)}`, "Awaiting a decision"], ageing: true },
  { title: "2 · Billed", basis: "Claims with a claim date in the period.", cards: ["Billed", "Approved so far", "Denial rate", "Clean claim rate"] },
  { title: "3 · Collected", basis: "Payments dated in the period, and the claims they completed.", cards: ["Cash received", "TDS deducted", "Cash realisation", "Realisation incl. TDS", "Unexplained shortfall", "Paid above approved", "Average days to pay", "Unallocated bank credits"] },
];

export function CfoReportSkeleton({ hospital, ageingRows }: { hospital: string; ageingRows: number }) {
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
        <div className="min-w-0">
          <p className="break-words text-xl font-semibold">{hospital}</p>
          <div className="mt-1"><Line text="text-sm" w="w-80" /></div>
        </div>
        <div className="flex flex-wrap gap-2"><Bone className="h-9 w-40" /><Bone className="h-9 w-36" /><Bone className="h-9 w-20" /></div>
      </div>
      {COHORTS.map((c) => (
        <div key={c.title}>
          <p className="text-base font-semibold">{c.title}</p>
          <p className="mb-3 text-sm text-muted-foreground">{c.basis}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {c.cards.map((label) => <StatSkeleton key={label} label={label} />)}
            {c.ageing ? (
              <div className="sm:col-span-2 xl:col-span-4">
                <DataTable head={["Age", ...["Claims", "Open AR", "Share"].map((h) => <span key={h} className="block text-right">{h}</span>)]}>
                  {Array.from({ length: ageingRows }, (_, r) => <tr key={r} className={tr}>{["w-20", "w-10", "w-24", "w-12"].map((w, i) => <td key={w} className={td}><div className={i ? "flex justify-end" : ""}><Line text="text-[13px]" w={w} /></div></td>)}</tr>)}
                </DataTable>
                <div className="mt-2"><Line text="text-xs" w="w-72" /></div>
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
