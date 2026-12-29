import { Skeleton } from "@anbase/components";
import { FULL_WIDTH } from "@/components/layout/full-width";

/** The page screen's own frame while its first page loads, so nothing moves when it arrives. */
export function PageScreenSkeleton({ label }: { label: string }) {
  return (
    <div className="flex min-h-0 flex-1 gap-2" role="status" {...FULL_WIDTH}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="hidden w-60 shrink-0 rounded-2xl bg-sidebar md:block" />
      <div
        aria-hidden
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 rounded-2xl bg-card px-4 pt-16 md:px-16"
      >
        <Skeleton className="h-10 w-2/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    </div>
  );
}
