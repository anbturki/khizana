import type { ReactNode } from "react";

export interface SettingsRowProps {
  readonly label: ReactNode;
  readonly control?: ReactNode;
}

/** A label on the start side and its control on the end, over a hairline. */
export function SettingsRow({ label, control }: SettingsRowProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-divider border-b py-2.5 last:border-b-0">
      <div className="flex min-w-0 flex-[1_1_15rem] items-center gap-3.5">{label}</div>
      {control === undefined ? null : <div className="flex items-center gap-2.5">{control}</div>}
    </div>
  );
}

export function RowText({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate font-medium text-[15px]">{title}</span>
      {detail === undefined ? null : (
        <span className="truncate text-muted-foreground text-sm">{detail}</span>
      )}
    </span>
  );
}
