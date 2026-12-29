"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@anbase/components";
import { cn } from "@anbase/ui";
import type { ReactElement, ReactNode } from "react";
import type { AppOption, AppOptionId } from "@/features/apps/app-options";
import { OptionRow } from "./option-row";

export interface OptionsMenuProps {
  readonly options: readonly AppOption[];
  readonly appName: string;
  readonly canManage: boolean;
  readonly label: string;
  readonly onChoose: (id: AppOptionId) => void;
  readonly align?: MenuAlign;
  /** Items shown above the options, such as the ways to open the app. */
  readonly leading?: ReactNode;
  readonly children: ReactElement;
}

export const MENU_ALIGNS = ["start", "end"] as const;
export type MenuAlign = (typeof MENU_ALIGNS)[number];

/** The wide-screen popover. A locked option stays focusable, so its reason is read out too. */
export function OptionsMenu({
  options,
  appName,
  canManage,
  label,
  onChoose,
  align = "end",
  leading,
  children,
}: OptionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        aria-label={label}
        className="flex w-80 flex-col gap-0.5 rounded-[1.25rem] bg-card p-2 shadow-(--shadow-menu)"
      >
        {leading}
        {options.map((option) => (
          <DropdownMenuItem
            aria-disabled={option.locked}
            className={cn(
              "items-start gap-3 rounded-2xl px-3.5 py-3",
              option.locked && "focus:bg-transparent",
            )}
            key={option.id}
            onSelect={(event) => {
              if (option.locked) {
                event.preventDefault();
                return;
              }
              onChoose(option.id);
            }}
          >
            <OptionRow appName={appName} canManage={canManage} option={option} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
