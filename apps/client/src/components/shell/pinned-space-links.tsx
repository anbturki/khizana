"use client";

import { cn } from "@anbase/ui";
import { FileText } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { usePins } from "@/features/pages/hooks";
import { spaceHref } from "@/features/pages/space-href";
import { useWorkspace } from "@/features/workspaces/workspace-context";

/** The member's pinned spaces beside the main sections; the open one changes tone only. */
export function PinnedSpaceLinks() {
  const pathname = usePathname();
  const { workspace } = useWorkspace();
  const pins = usePins(workspace.id);

  return (pins.data?.data ?? []).map((space) => {
    const href = spaceHref(workspace.slug, space);
    const active = pathname === href;
    return (
      <Link
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-2 rounded-full px-4 py-2.5 font-medium text-sm transition-colors",
          FOCUS_RING,
          active
            ? "bg-card text-foreground"
            : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
        )}
        href={href}
        key={space.id}
      >
        {space.icon === null ? (
          <FileText aria-hidden className="size-[18px]" />
        ) : (
          <span aria-hidden>{space.icon}</span>
        )}
        {space.name}
      </Link>
    );
  });
}
