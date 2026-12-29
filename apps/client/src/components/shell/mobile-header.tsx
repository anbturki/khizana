import { cn } from "@anbase/ui";
import { ActivityButton } from "./activity-button";
import { NotificationsButton } from "./notifications-button";
import { WorkspaceSwitcher } from "./workspace-switcher";

export function MobileHeader({ className }: { className?: string }) {
  return (
    <header className={cn("items-center justify-between gap-2 px-2 pt-2 pb-1", className)}>
      <WorkspaceSwitcher variant="compact" />
      <div className="flex items-center gap-1">
        <ActivityButton />
        <NotificationsButton />
      </div>
    </header>
  );
}
