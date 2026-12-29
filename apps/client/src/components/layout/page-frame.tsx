import { PageHeader } from "@anbase/components";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface PageFrameProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly icon?: LucideIcon;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** A page inside the workspace shell: header, then a flex column that empty states centre in. */
export function PageFrame({ title, description, icon, actions, children }: PageFrameProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      <PageHeader actions={actions} description={description} icon={icon} title={title} />
      <div className="flex min-h-0 flex-1 flex-col gap-4">{children}</div>
    </div>
  );
}
