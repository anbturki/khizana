import type { ReactNode } from "react";

export interface LinkStepProps {
  /** Drawn for sighted readers; the ordered list already numbers it for screen readers. */
  readonly number: number;
  readonly title: string;
  readonly detail: ReactNode;
  readonly children?: ReactNode;
}

export function LinkStep({ number, title, detail, children }: LinkStepProps) {
  return (
    <li className="flex gap-3.5">
      <span
        aria-hidden
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-[13px] text-primary-foreground"
      >
        {number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold text-[15px]">{title}</span>
        <span className="text-muted-foreground text-sm leading-normal">{detail}</span>
        {children}
      </div>
    </li>
  );
}
