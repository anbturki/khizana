"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@anbase/components";
import { LogOut, Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactElement, useState } from "react";
import { signOut } from "@/features/session/sign-out";
import { DEFAULT_SETTINGS_SECTION } from "@/features/settings/sections";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { SIGN_IN_PATH } from "@/lib/routes";
import { useOverlay } from "@/lib/use-overlay";

export const MENU_SIDES = ["top", "bottom", "right"] as const;
export type MenuSide = (typeof MENU_SIDES)[number];

export interface UserMenuProps {
  /** The trigger: a button element, given the menu's open state and keyboard handling. */
  readonly children: ReactElement;
  readonly side: MenuSide;
}

export function UserMenu({ children, side }: UserMenuProps) {
  const t = useTranslations("shell");
  const { user } = useWorkspace();
  const settings = useOverlay(OVERLAY_PARAMS.settings);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    window.location.assign(SIGN_IN_PATH);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56" side={side}>
        <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
          {user.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => settings.open(DEFAULT_SETTINGS_SECTION)}>
          <Settings2 aria-hidden />
          {t("settings")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={signingOut} onSelect={handleSignOut}>
          <LogOut aria-hidden />
          {signingOut ? t("signingOut") : t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The name the account menu is labelled with: the user's name, else their email. */
export function useAccountName(): string {
  const { user } = useWorkspace();
  return user.name === "" ? user.email : user.name;
}
