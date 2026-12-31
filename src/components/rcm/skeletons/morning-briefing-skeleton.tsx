import { Line, StatSkeleton } from "./skeleton-container";

const HEAD = ["Claim", "Payer", "Status", "Amount", "Why it is here"];

export function MorningBriefingSkeleton({ hospital }: { hospital: string }) {
  return (
    <div className="space-y-6">
      <div className="border-b pb-3">
        <p className="text-xs font-semibold uppercase text-primary">RCM Buddy / Morning briefing</p>
        <p className="mt-1 break-words text-xl font-semibold">{hospital}</p>
        <div className="mt-1"><Line text="text-xs" w="w-96" /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatSkeleton label="Approved, still unpaid" hint="Approved less cash, TDS and adjustments; all dates" />
        <StatSkeleton label="Billed, awaiting decision" hint="With the payer, no approval recorded yet" />
        <StatSkeleton label="Open claims with payers" hint="Submitted and not fully paid" />
      </div>
      {[0, 1, 2, 3, 4, 5].map((s) => (
        <div key={s}>
          <Line text="text-base" w="w-64" />
          <div className="mb-2"><Line text="text-xs" w="w-96" /></div>
          <div className="overflow-hidden rounded-md border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b bg-muted/50"><tr>{HEAD.map((h) => <th key={h} className="px-2 py-1.5 text-left text-xs font-medium text-muted-foreground">{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {[0, 1, 2, 3].map((r) => (
                  <tr key={r}>{["w-32", "w-28", "w-20", "w-20", "w-44"].map((w, i) => <td key={i} className="px-2 py-1.5"><Line text="text-sm" w={w} /></td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
