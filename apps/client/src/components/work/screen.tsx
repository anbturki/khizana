import { cn } from "@anbase/ui";
import type { ReactNode } from "react";

/** One scrolling Work screen, full width: it takes the space the frame leaves and scrolls inside. */
export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className={cn("flex w-full flex-1 flex-col gap-3 px-3 py-3 md:px-5 md:py-4", className)}>
        {children}
      </div>
    </div>
  );
}

export interface ScreenHeadProps {
  readonly eyebrow?: ReactNode;
  readonly title: ReactNode;
  readonly actions?: ReactNode;
}

export function ScreenHead({ eyebrow, title, actions }: ScreenHeadProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-col">
        {eyebrow === undefined ? null : (
          <span className="truncate text-muted-foreground text-xs">{eyebrow}</span>
        )}
        <h2 className="truncate font-semibold text-lg leading-tight">{title}</h2>
      </div>
      {actions === undefined ? null : <div className="flex flex-wrap gap-1.5">{actions}</div>}
    </div>
  );
}

export interface SectionTitleProps {
  readonly children: ReactNode;
  readonly aside?: ReactNode;
  /** An info tip next to the title, in place of a helper paragraph. */
  readonly info?: ReactNode;
}

export function SectionTitle({ children, aside, info }: SectionTitleProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1">
        <h3 className="font-medium text-muted-foreground text-xs">{children}</h3>
        {info}
      </div>
      {aside}
    </div>
  );
}

/** A centred empty or quiet note inside a section that already fills its parent. */
export function Quiet({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center py-6 text-center text-muted-foreground text-sm">
      {children}
    </div>
  );
}
