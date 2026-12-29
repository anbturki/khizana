import { EmptyState, type EmptyStateProps, StateRegion } from "@anbase/components";

/** An empty list, centred in the space the page has left: the same spot on every page. */
export function EmptyRegion(props: EmptyStateProps) {
  return (
    <StateRegion>
      <EmptyState className="w-full" {...props} />
    </StateRegion>
  );
}
