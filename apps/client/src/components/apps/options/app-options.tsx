"use client";

import { ConfirmDialog } from "@anbase/components";
import { cn } from "@anbase/ui";
import { Ellipsis } from "lucide-react";
import { useTranslations } from "next-intl";
import { OpenAppDropdownItems } from "@/components/app-sheet/open-app-menu-items";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { Installation } from "@/features/apps/api";
import { type AppOptionId, appOptions } from "@/features/apps/app-options";
import { useOpensInHost } from "@/features/apps/use-open-app-actions";
import { canManageApps } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS, readAppParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { type MenuAlign, OptionsMenu } from "./options-menu";
import { OptionsSheet } from "./options-sheet";
import { useOptionActions } from "./use-option-actions";

const PERMISSIONS: AppOptionId = "permissions";
const DELETE_DATA: AppOptionId = "delete_data";

export interface AppOptionsProps {
  readonly installation: Installation;
  /** The trigger's look; it is the same control on every screen size. */
  readonly triggerClassName: string;
  /** Which edge of the trigger the popover lines up with; "start" opens it towards the page. */
  readonly menuAlign?: MenuAlign;
}

/**
 * An installed app's options: a popover on wide screens, a bottom sheet on phones. Only the
 * sheet is in the URL (?options=<app>); a popover menu has no history entry of its own.
 */
export function AppOptions({ installation, triggerClassName, menuAlign }: AppOptionsProps) {
  const t = useTranslations("appOptions");
  const apps = useTranslations("apps");
  const common = useTranslations("common");
  const { workspace } = useWorkspace();
  const sheet = useOverlay(OVERLAY_PARAMS.options);
  const actions = useOptionActions(installation.app);
  const opensInHost = useOpensInHost(installation);
  const canManage = canManageApps(workspace.role);
  const options = appOptions(installation, canManage);
  const name = installation.name;
  const label = t("label", { name });
  const sheetOpen = readAppParam(sheet.params, OVERLAY_PARAMS.options) === installation.app;
  const triggerClass = cn("items-center justify-center", FOCUS_RING, triggerClassName);

  // Permissions and Delete data take the sheet's place in history, so Back returns to the page.
  function chooseFromSheet(id: AppOptionId) {
    if (id === PERMISSIONS) {
      sheet.swapTo(OVERLAY_PARAMS.review, installation.app);
      return;
    }
    if (id === DELETE_DATA) {
      sheet.swapTo(OVERLAY_PARAMS.deleteData, installation.app);
      return;
    }
    sheet.close();
    actions.choose(id);
  }

  return (
    <div className="relative flex">
      <OptionsMenu
        align={menuAlign}
        appName={name}
        canManage={canManage}
        label={label}
        leading={opensInHost ? <OpenAppDropdownItems app={installation.app} /> : null}
        onChoose={actions.choose}
        options={options}
      >
        <button
          aria-label={label}
          className={cn("hidden md:flex", triggerClass)}
          disabled={actions.pending}
          type="button"
        >
          <Ellipsis aria-hidden className="size-[18px]" />
        </button>
      </OptionsMenu>
      <button
        aria-expanded={sheetOpen}
        aria-label={label}
        className={cn("flex md:hidden", triggerClass)}
        disabled={actions.pending}
        onClick={() => sheet.open(installation.app)}
        type="button"
      >
        <Ellipsis aria-hidden className="size-[18px]" />
      </button>
      <OptionsSheet
        appName={name}
        canManage={canManage}
        label={label}
        onChoose={chooseFromSheet}
        onClose={sheet.close}
        open={sheetOpen}
        options={options}
      />
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={apps("uninstall")}
        description={apps("uninstallDescription")}
        error={actions.uninstallError}
        onConfirm={actions.uninstall}
        onOpenChange={actions.setConfirmingUninstall}
        open={actions.confirmingUninstall}
        pending={actions.pending}
        pendingLabel={apps("uninstalling")}
        title={apps("uninstallTitle", { name })}
        variant="destructive"
      />
      {actions.error === null ? null : (
        <p
          className="absolute end-0 top-full z-10 mt-1 w-max max-w-64 rounded-lg bg-card px-2.5 py-1.5 text-destructive text-xs"
          role="alert"
        >
          {actions.error}
        </p>
      )}
    </div>
  );
}
