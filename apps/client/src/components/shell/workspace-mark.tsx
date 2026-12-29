import { cn } from "@anbase/ui";
import { initials } from "@/lib/initials";

export interface WorkspaceMarkProps {
  readonly name: string;
  readonly className?: string;
}

export function WorkspaceMark({ name, className }: WorkspaceMarkProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center bg-primary font-bold text-primary-foreground",
        className,
      )}
    >
      {initials(name, 1)}
    </span>
  );
}
