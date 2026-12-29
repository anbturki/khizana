"use client";

import { useTranslations } from "next-intl";
import { PanelSection } from "@/components/layout/panel-section";
import { AccountAvatar } from "@/components/shell/account-avatar";
import { useAccountName } from "@/components/shell/user-menu";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { RowText, SettingsRow } from "../settings-row";

/** The signed-in person as the session knows them. Editing waits for a host endpoint. */
export function ProfilePane() {
  const t = useTranslations("settings.profile");
  const { user } = useWorkspace();
  const name = useAccountName();
  return (
    <PanelSection description={t("description")} size="pane" title={t("title")}>
      <div className="flex flex-col">
        <SettingsRow
          label={
            <>
              <AccountAvatar image={user.image ?? ""} name={name} />
              <RowText detail={user.email} title={name} />
            </>
          }
        />
        <SettingsRow label={<RowText detail={user.email} title={t("email")} />} />
      </div>
    </PanelSection>
  );
}
