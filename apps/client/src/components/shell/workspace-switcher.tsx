"use client";

import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import { Check, ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { personalSlug } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { workspacePath } from "@/lib/routes";
import { CreateWorkspaceDialog } from "./create-workspace-dialog";
import { WorkspaceMark } from "./workspace-mark";

export const SWITCHER_VARIANTS = ["bar", "compact", "rail"] as const;
export type SwitcherVariant = (typeof SWITCHER_VARIANTS)[number];

const TRIGGER_CLASSES = {
  bar: "rounded-lg bg-card py-0.5 ps-0.5 pe-2",
  compact: "rounded-full bg-card py-0.5 ps-0.5 pe-2.5",
  rail: "rounded-xl",
} as const satisfies Record<SwitcherVariant, string>;

const MARK_CLASSES = {
  bar: "size-6 rounded-md text-xs",
  compact: "size-7 rounded-full text-xs",
  rail: "size-11 rounded-xl text-base",
} as const satisfies Record<SwitcherVariant, string>;

const SHOWS_NAME = { bar: true, compact: true, rail: false } as const satisfies Record<
  SwitcherVariant,
  boolean
>;

export function WorkspaceSwitcher({ variant }: { variant: SwitcherVariant }) {
  const t = useTranslations("shell");
  const { workspace, workspaces, user } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const ownSlug = personalSlug(user.id);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            aria-label={t("switcherLabel", { name: workspace.name })}
            className={cn(
              "flex min-w-0 items-center gap-2.5 font-semibold text-sm",
              FOCUS_RING,
              TRIGGER_CLASSES[variant],
            )}
            type="button"
          >
            <WorkspaceMark className={MARK_CLASSES[variant]} name={workspace.name} />
            {SHOWS_NAME[variant] ? (
              <>
                <span className="truncate">{workspace.name}</span>
                <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </>
            ) : null}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56">
          <DropdownMenuLabel>{t("switcherHeading")}</DropdownMenuLabel>
          {workspaces.map((item) => (
            <DropdownMenuItem asChild key={item.id}>
              <Link
                aria-current={item.id === workspace.id ? "page" : undefined}
                href={workspacePath(item.slug)}
              >
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                {item.slug === ownSlug ? <Badge size="compact">{t("personal")}</Badge> : null}
                {item.id === workspace.id ? (
                  <Check aria-label={t("current")} className="text-foreground" />
                ) : null}
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus aria-hidden />
            {t("newWorkspace")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateWorkspaceDialog onOpenChange={setCreating} open={creating} />
    </>
  );
}
