"use client";

import { ContextMenuItem } from "@anbase/components";
import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import { OpenAppContextItems } from "@/components/app-sheet/open-app-menu-items";
import { AppIcon } from "@/components/apps/app-icon";
import { AppOptions } from "@/components/apps/options/app-options";
import { OptionRow } from "@/components/apps/options/option-row";
import { useOptionActions } from "@/components/apps/options/use-option-actions";
import type { Installation } from "@/features/apps/api";
import { appOptions } from "@/features/apps/app-options";
import { LAUNCHER_STATES, type LauncherApp } from "@/features/apps/status";
import { useOpensInHost } from "@/features/apps/use-open-app-actions";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { LauncherTile } from "./launcher-tile";

export interface AppLauncherTileProps {
  readonly app: LauncherApp;
  readonly installation: Installation;
  readonly action: { readonly href: string };
}

const CORNER_BUTTON =
  "size-8 rounded-full bg-card/90 text-muted-foreground shadow-sm hover:text-foreground";

export function AppLauncherTile({ app, installation, action }: AppLauncherTileProps) {
  const t = useTranslations("home");
  const { workspace } = useWorkspace();
  const canManage = canManageApps(workspace.role);
  const actions = useOptionActions(app.app);
  const options = appOptions(installation, canManage);
  const optionItems = options.map((option) => (
    <ContextMenuItem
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
        actions.choose(option.id);
      }}
    >
      <OptionRow appName={app.name} canManage={canManage} option={option} />
    </ContextMenuItem>
  ));
  const opensInHost = useOpensInHost(installation);
  const menu = (
    <>
      {opensInHost ? <OpenAppContextItems app={app.app} /> : null}
      {optionItems}
    </>
  );
  return (
    <LauncherTile
      action={action}
      corner={
        <AppOptions
          installation={installation}
          menuAlign="start"
          triggerClassName={CORNER_BUTTON}
        />
      }
      glyph={<AppIcon accent={app.accent} icon={app.icon} size="launcher" />}
      label={app.name}
      menu={menu}
      note={app.state === LAUNCHER_STATES.needsAccess ? t("needsAccess") : undefined}
    />
  );
}
