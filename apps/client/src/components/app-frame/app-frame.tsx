import { cn } from "@anbase/ui";
import type { ReactNode } from "react";

export const APP_CONTENT_ID = "app-content";

export interface AppFrameProps {
  /** Lets the app tone the whole page. */
  readonly className?: string;
  /** The app's own UI. It owns everything inside the sheet, including any sidebar, tabs or bottom bar. */
  readonly children: ReactNode;
}

/**
 * The room an app runs in: the host's sheet supplies the header, so this is one container that
 * takes the sheet's whole width and answers to it with container queries.
 */
export function AppFrame({ className, children }: AppFrameProps) {
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col bg-background", className)}>
      <main className="@container flex min-h-0 min-w-0 flex-1 flex-col" id={APP_CONTENT_ID}>
        {children}
      </main>
    </div>
  );
}
