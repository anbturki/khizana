import type { ReactNode } from "react";

/** A caption above one control; the control carries its own accessible name. */
export interface FieldRowProps {
  readonly label: string;
  readonly children: ReactNode;
  /** An info tip next to the caption, in place of a helper paragraph. */
  readonly info?: ReactNode;
}

export function FieldRow({ label, children, info }: FieldRowProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center gap-1">
        <span aria-hidden className="font-medium text-muted-foreground text-xs">
          {label}
        </span>
        {info}
      </div>
      {children}
    </div>
  );
}

/** As many fields side by side as fit; two on a phone. */
export function FieldGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
      {children}
    </div>
  );
}
