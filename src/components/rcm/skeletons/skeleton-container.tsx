import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const FADE_MS = 200;
const SLOW_MS = 3000;

/**
 * Shows `skeleton` while loading, then crossfades to `children` and unmounts the skeleton.
 * Content that is already cached appears at once, with no fade.
 */
export function SkeletonContainer({ loading, skeleton, label, children }: { loading: boolean; skeleton: ReactNode; label: string; children?: ReactNode }) {
  const [phase, setPhase] = useState<"loading" | "leaving" | "ready">(loading ? "loading" : "ready");
  const [slow, setSlow] = useState(false);
  if (loading && phase !== "loading") setPhase("loading");
  if (!loading && phase === "loading") setPhase("leaving");

  useEffect(() => {
    if (phase === "ready") return;
    const timer = setTimeout(() => (phase === "loading" ? setSlow(true) : setPhase("ready")), phase === "loading" ? SLOW_MS : FADE_MS);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [phase]);

  return (
    <div className="relative" aria-busy={loading}>
      {phase !== "ready" && (
        <div aria-hidden="true" data-testid="skeleton" className={cn(!loading && "pointer-events-none absolute inset-0 overflow-hidden animate-out fade-out-0 fill-mode-forwards duration-200 ease-out motion-reduce:hidden print:hidden")}>
          {skeleton}
        </div>
      )}
      {loading ? (
        <div role="status" className="mt-3 text-[12px] text-muted-foreground">
          <span className="sr-only">{label}</span>
          {slow ? <span> Still loading live records. This can take longer on a slow connection.</span> : null}
        </div>
      ) : (
        <div className={cn(phase === "leaving" && "animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none")}>{children}</div>
      )}
    </div>
  );
}

export function Bone({ className }: { className?: string }) {
  return <span className={cn("block animate-pulse rounded bg-muted-foreground/15 motion-reduce:animate-none", className)} />;
}

/** One line of text: takes the line height of the given text size, so it is exactly as tall as the real text. */
export function Line({ text, w }: { text: string; w: string }) {
  return <span className={cn("flex h-[1lh] items-center", text)}><Bone className={cn("h-[0.75em] max-w-full", w)} /></span>;
}

/** Same frame as StatCard; fixed labels and hints show as text so they wrap identically. */
export function StatSkeleton({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-1.5"><Line text="text-2xl" w="w-32" /></div>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : <div className="mt-1"><Line text="text-[11px]" w="w-28" /></div>}
    </div>
  );
}
