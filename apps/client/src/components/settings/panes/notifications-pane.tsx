"use client";

import { TELEGRAM_LINK_STATUSES } from "@khizana/shared/host";
import { BellOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { PanelSection } from "@/components/layout/panel-section";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useCatalog } from "@/features/apps/hooks";
import { useTelegramLink } from "@/features/integrations/hooks";
import { TELEGRAM_CHANNEL } from "@/features/integrations/link-code";
import type { ChannelSetting } from "@/features/notifications/api";
import { useNotificationSettings, useSetNotificationSetting } from "@/features/notifications/hooks";
import { PUSH_CHANNEL } from "@/features/push/api";
import { usePushReady } from "@/features/push/hooks";
import { SETTINGS_VIEW, type SettingsView } from "@/features/settings/sections";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { SectionLink } from "../section-link";
import { NotificationAppRows } from "./notification-app-rows";
import { PushDeviceRow } from "./push-device-row";
import { RemindersSection } from "./reminders-section";

function groupByApp(settings: readonly ChannelSetting[]): Map<string, ChannelSetting[]> {
  const byApp = new Map<string, ChannelSetting[]>();
  for (const setting of settings) {
    byApp.set(setting.app, [...(byApp.get(setting.app) ?? []), setting]);
  }
  return byApp;
}

/** A switch would do nothing until its channel has somewhere to send, so it stays hidden. */
function shownSettings(
  settings: readonly ChannelSetting[],
  telegramLinked: boolean,
  pushReady: boolean,
) {
  return settings.filter((setting) => {
    if (setting.channel === TELEGRAM_CHANNEL) return telegramLinked;
    if (setting.channel === PUSH_CHANNEL) return pushReady;
    return true;
  });
}

interface NotificationRowsProps {
  readonly onOpenIntegrations: () => void;
}

function NotificationRows({ onOpenIntegrations }: NotificationRowsProps) {
  const t = useTranslations("settings.notifications");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const settings = useNotificationSettings(workspace.id);
  const save = useSetNotificationSetting(workspace.id);
  const catalog = useCatalog();
  const telegramStatus = useTelegramLink().data?.status;
  const pushReady = usePushReady(workspace.id);

  if (settings.isPending) return <LoadingRegion label={states("loading")} />;
  if (settings.isError)
    return <ErrorRegion error={settings.error} onRetry={() => settings.refetch()} />;
  const telegramLinked = telegramStatus === TELEGRAM_LINK_STATUSES.linked;
  const byApp = groupByApp(shownSettings(settings.data.data, telegramLinked, pushReady));
  if (!byApp.size)
    return (
      <EmptyRegion description={t("emptyDescription")} icon={BellOff} title={t("emptyTitle")} />
    );
  const names = new Map((catalog.data?.data ?? []).map((entry) => [entry.app, entry.name]));
  const offersTelegram = settings.data.data.some(({ channel }) => channel === TELEGRAM_CHANNEL);
  const showTelegramHint = offersTelegram && telegramStatus === TELEGRAM_LINK_STATUSES.notLinked;

  return (
    <div className="flex flex-col">
      {[...byApp].map(([app, channels]) => (
        <NotificationAppRows
          app={app}
          disabled={save.isPending}
          key={app}
          name={names.get(app) ?? app}
          onChange={(setting) => save.mutate(setting)}
          settings={channels}
        />
      ))}
      {save.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {save.error.message}
        </p>
      )}
      {showTelegramHint ? (
        <p className="pt-3 text-muted-foreground text-sm">
          {t.rich("telegramHint", {
            link: (chunks) => <SectionLink onClick={onOpenIntegrations}>{chunks}</SectionLink>,
          })}
        </p>
      ) : null}
    </div>
  );
}

export function NotificationsPane({ onSelect }: { onSelect: (view: SettingsView) => void }) {
  const t = useTranslations("settings.notifications");
  return (
    <PanelSection description={t("description")} size="pane" title={t("title")}>
      <PushDeviceRow />
      <NotificationRows onOpenIntegrations={() => onSelect(SETTINGS_VIEW.integrations)} />
      <RemindersSection />
    </PanelSection>
  );
}
