import { cn } from "@anbase/ui";
import type { ReactNode } from "react";

export function KeyHint({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "rounded-lg border border-border bg-card px-2 py-0.5 font-sans text-muted-foreground text-xs",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
