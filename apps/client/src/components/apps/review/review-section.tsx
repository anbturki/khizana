import type { ReactNode } from "react";

export interface ReviewSectionProps {
  readonly headingId: string;
  readonly title: string;
  readonly children: ReactNode;
}

/** A card on the phone's full screen; on wide screens it sits flat on the dialog's own surface. */
export function ReviewSection({ headingId, title, children }: ReviewSectionProps) {
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-2.5 rounded-2xl bg-card p-4 md:rounded-none md:bg-transparent md:p-0"
    >
      <h3 className="font-bold text-[13px] text-muted-foreground" id={headingId}>
        {title}
      </h3>
      {children}
    </section>
  );
}
