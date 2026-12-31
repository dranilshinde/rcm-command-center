import type { ReactNode } from "react";
import { Bone, Line } from "./skeleton-container";

const MONEY = ["Claimed", "Approved", "Settled", "TDS", "Copay", "Shortfall", "Hospital discount", "Patient paid", "Resolved adjustments", "Open gap"];

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <div className="rounded-lg border border-border bg-card p-4"><p className="mb-3 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>{children}</div>;
}
const lines = (n: number) => <div className="space-y-1">{Array.from({ length: n }, (_, i) => <Line key={i} text="text-[13px]" w={i % 2 ? "w-3/5" : "w-4/5"} />)}</div>;

export function ClaimDetailSkeleton() {
  return (
    <div>
      <div className="mb-2"><Line text="text-[12px]" w="w-40" /></div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div><Line text="text-xl" w="w-72" /><div className="mt-1"><Line text="text-[13px]" w="w-80" /></div></div>
        <div className="flex gap-2"><Bone className="h-5 w-20" /><Bone className="h-5 w-24" /></div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2"><Bone className="h-8 w-28" /><Bone className="h-8 w-32" /><Bone className="h-8 w-24" /><Bone className="h-8 w-52" /></div>
      <div className="mb-6 border-y border-border py-5">
        <p className="mb-4 text-base font-semibold">Recovery advisor</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {[["Denial / processing risk index", "Not a probability of denial; low scores do not guarantee payment."], ["Chase priority", ""], ["Approved receivable outstanding", "Approved − received − TDS; not an estimate of recoverable denial value."]].map(([l, hint]) => (
            <div key={l}><p className="text-[12px] text-muted-foreground">{l}</p><div className="mt-1"><Line text="text-lg" w="w-28" /></div>{hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : <div className="mt-1"><Line text="text-[12px]" w="w-44" /></div>}</div>
          ))}
        </div>
        <div className="mt-4 border-l-2 border-primary pl-3"><p className="text-[11px] font-semibold uppercase text-primary">Recommended next move</p><div className="mt-1"><Line text="text-sm" w="w-96" /></div></div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">{lines(5)}{lines(5)}</div>
        <div className="mt-6 grid gap-4 border-t border-border pt-4 md:grid-cols-2"><Bone className="h-60" /><Bone className="h-60" /></div>
      </div>
      <div className="mb-4 rounded-md border bg-card p-4">
        <p className="mb-3 text-sm font-semibold">Government scheme: documents & query reply</p>
        <div className="grid gap-4 lg:grid-cols-2"><div><div className="mb-2 grid grid-cols-2 gap-2"><Bone className="h-9" /><Bone className="h-9" /></div>{lines(11)}<Bone className="mt-3 h-8 w-44" /><div className="mt-2"><Line text="text-[12px]" w="w-full" /><Line text="text-[12px]" w="w-3/5" /></div></div><div className="space-y-2"><Line text="text-sm" w="w-48" /><Bone className="h-20" /><Line text="text-sm" w="w-56" /><Bone className="h-24" /></div></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Money">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-4">
              {MONEY.map((l) => <div key={l}><p className="text-[11px] text-muted-foreground">{l}</p><Line text="text-[15px]" w="w-20" /></div>)}
            </div>
          </Card>
          <Card title="Timeline">
            <div className="ml-2 border-l border-border">
              {[0, 1, 2, 3].map((i) => <div key={i} className="relative mb-3 ml-4"><Bone className="absolute -left-[21px] top-1.5 size-2.5 rounded-full" /><Line text="text-[13px]" w="w-56" /><Line text="text-[11px]" w="w-36" /></div>)}
            </div>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Readiness">{lines(3)}</Card>
          <Card title="Open tasks">{lines(2)}</Card>
          <Card title="Patient & admission">{lines(12)}</Card>
        </div>
      </div>
    </div>
  );
}
