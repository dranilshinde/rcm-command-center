import { Bone, Line } from "./skeleton-container";

export function FieldQueueSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <Line text="text-base" w="w-36" />
              <div className="mt-1"><Line text="text-base" w="w-44" /></div>
              <div className="mt-0.5"><Line text="text-[12px]" w="w-56" /></div>
            </div>
            <Bone className="h-5 w-14" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Line text="text-[12px]" w="w-16" /><Bone className="h-5 w-8" /><Line text="text-[12px]" w="w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function FieldClaimSkeleton() {
  return (
    <div className="space-y-4 pb-8">
      <div className="flex min-h-11 items-center"><Bone className="h-4 w-28" /></div>
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1"><Line text="text-lg" w="w-40" /><div className="mt-1"><Line text="text-base" w="w-44" /></div></div>
          <Bone className="h-5 w-14" />
        </div>
        <div className="mt-1"><Line text="text-[13px]" w="w-60" /></div>
        <div className="mt-3"><Line text="text-sm" w="w-72" /></div>
      </div>
      <Bone className="h-32 w-full rounded-xl" />
      <Bone className="h-56 w-full rounded-xl" />
    </div>
  );
}
