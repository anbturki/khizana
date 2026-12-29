"use client";

import { Button } from "@anbase/components";
import { BellRing, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { PanelSection } from "@/components/layout/panel-section";
import { SectionLink } from "@/components/settings/section-link";
import { APP_TONES } from "@/features/apps/appearance";
import { usePushConfig } from "@/features/push/hooks";
import { SETTINGS_VIEW, type SettingsView } from "@/features/settings/sections";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { IntegrationRow } from "./integration-row";
import { TelegramIntegrationRow, TelegramPhoneAction } from "./telegram-integration-row";

export function IntegrationsPane({ onSelect }: { onSelect: (view: SettingsView) => void }) {
  const t = useTranslations("integrations");
  const { user, workspace } = useWorkspace();
  const pushOffered = usePushConfig(workspace.id).data?.enabled === true;
  const openTelegram = () => onSelect(SETTINGS_VIEW.telegram);
  const openNotifications = () => onSelect(SETTINGS_VIEW.notifications);
  const manage = (
    <Button onClick={openNotifications} rounded="xl" type="button" variant="secondary">
      {t("manage")}
    </Button>
  );

  return (
    <PanelSection description={t("description")} size="pane" title={t("title")}>
      <div className="flex flex-col">
        <TelegramIntegrationRow onOpen={openTelegram} />
        <IntegrationRow
          action={manage}
          badge={{ label: t("status.linked"), tone: "success" }}
          detail={t("email.detail", { email: user.email })}
          icon={Mail}
          name={t("email.name")}
          tone={APP_TONES.teal}
        />
        {pushOffered ? (
          <IntegrationRow
            action={manage}
            detail={t("webPush.detail")}
            icon={BellRing}
            name={t("webPush.name")}
            tone={APP_TONES.amber}
          />
        ) : null}
      </div>
      <TelegramPhoneAction onOpen={openTelegram} />
      <p className="mt-2 rounded-2xl bg-well px-4 py-3 text-sm">
        {t.rich("notificationsHint", {
          link: (chunks) => <SectionLink onClick={openNotifications}>{chunks}</SectionLink>,
        })}
      </p>
    </PanelSection>
  );
}
