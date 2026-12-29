"use client";

import { useTranslations } from "next-intl";
import { PanelSection } from "@/components/layout/panel-section";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { RowText, SettingsRow } from "../settings-row";
import { InstallAppRow } from "./install-app-row";

/** What the workspace is and the caller's place in it; the api has no rename yet. */
export function GeneralPane() {
  const t = useTranslations("settings.general");
  const members = useTranslations("members");
  const { workspace } = useWorkspace();
  const kind = workspace.personal ? t("personal") : t("shared");
  return (
    <PanelSection description={t("description")} size="pane" title={t("title")}>
      <div className="flex flex-col">
        <SettingsRow label={<RowText detail={kind} title={workspace.name} />} />
        <SettingsRow
          control={
            <span className="font-medium text-muted-foreground text-sm">
              {members(`role.${workspace.role}`)}
            </span>
          }
          label={<RowText detail={t("roleDetail")} title={t("role")} />}
        />
        <InstallAppRow />
      </div>
      {workspace.personal ? (
        <p className="rounded-[0.875rem] bg-background px-4 py-3 text-muted-foreground text-sm">
          {members("personalNote")}
        </p>
      ) : null}
    </PanelSection>
  );
}
