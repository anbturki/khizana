import { cn } from "@anbase/ui";
import { type ReactNode, useId } from "react";

export interface SurfaceSectionProps {
  readonly title: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A titled card that separates from the page by tone, not by a border. */
export function SurfaceSection({ title, className, children }: SurfaceSectionProps) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn("flex min-w-0 flex-col gap-4 rounded-3xl bg-card p-5 md:p-6", className)}
    >
      <h2 className="font-bold text-base" id={headingId}>
        {title}
      </h2>
      {children}
    </section>
  );
}
