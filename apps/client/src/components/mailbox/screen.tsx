import type { ReactNode } from "react";

/** One scrolling Mailbox screen, full width: it takes the space the frame leaves and scrolls inside. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="flex w-full flex-1 flex-col gap-4 px-3 py-3 md:px-5 md:py-4">{children}</div>
    </div>
  );
}

export interface ScreenHeadProps {
  readonly title: ReactNode;
  readonly actions?: ReactNode;
}

export function ScreenHead({ title, actions }: ScreenHeadProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="truncate font-semibold text-lg leading-tight">{title}</h2>
      {actions === undefined ? null : <div className="flex flex-wrap gap-1.5">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-medium text-muted-foreground text-xs">{children}</h3>
      {aside}
    </div>
  );
}
