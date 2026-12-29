import { cn } from "@anbase/ui";
import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";

export interface SectionLinkProps {
  readonly onClick: () => void;
  readonly children: ReactNode;
}

/** Link-styled text inside a sentence that opens another settings view in place. */
export function SectionLink({ onClick, children }: SectionLinkProps) {
  return (
    <button
      className={cn(
        "rounded font-medium text-primary-text underline-offset-4 hover:underline",
        FOCUS_RING,
      )}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}
