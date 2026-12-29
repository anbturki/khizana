import type { ReactNode } from "react";
import { useId } from "react";

/** One titled group in the properties panel, separated from the next by space alone. */
export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3
        className="font-semibold text-[11px] text-muted-foreground uppercase tracking-wider"
        id={id}
      >
        {title}
      </h3>
      {children}
    </section>
  );
}
