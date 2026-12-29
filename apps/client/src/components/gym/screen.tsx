import { cn } from "@anbase/ui";
import type { ReactNode } from "react";

/** One scrolling Gym screen: it takes the space the frame leaves and scrolls inside it. */
export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div
        className={cn(
          "mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-5 pt-6 pb-8 md:pt-8",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export interface ScreenHeadProps {
  readonly eyebrow?: ReactNode;
  readonly title: ReactNode;
  readonly actions?: ReactNode;
  readonly children?: ReactNode;
}

export function ScreenHead({ eyebrow, title, actions, children }: ScreenHeadProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        {eyebrow === undefined ? null : <Eyebrow>{eyebrow}</Eyebrow>}
        <h2 className="font-bold text-xl leading-tight tracking-tight md:text-2xl">{title}</h2>
        {children}
      </div>
      {actions === undefined ? null : <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.08em]">
      {children}
    </span>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.08em]">
        {children}
      </h3>
      {aside === undefined ? null : <span className="text-muted-foreground text-xs">{aside}</span>}
    </div>
  );
}
