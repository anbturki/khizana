"use client";

import { Switch } from "@anbase/components";
import { BellOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { RowText, SettingsRow } from "@/components/settings/settings-row";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useCatalog } from "@/features/apps/hooks";
import { TELEGRAM_CHANNEL } from "@/features/integrations/link-code";
import { useNotificationSettings, useSetNotificationSetting } from "@/features/notifications/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

/** The same per-app channel choices as the Notifications section, narrowed to Telegram. */
function TelegramSwitchList() {
  const t = useTranslations("telegramLink");
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const settings = useNotificationSettings(workspace.id);
  const save = useSetNotificationSetting(workspace.id);
  const catalog = useCatalog();

  if (settings.isPending) return <LoadingRegion label={states("loading")} />;
  if (settings.isError)
    return <ErrorRegion error={settings.error} onRetry={() => settings.refetch()} />;
  const telegram = settings.data.data.filter(({ channel }) => channel === TELEGRAM_CHANNEL);
  if (!telegram.length) return <EmptyRegion icon={BellOff} title={t("appsEmpty")} />;
  const names = new Map((catalog.data?.data ?? []).map((entry) => [entry.app, entry.name]));

  return (
    <>
      {telegram.map((setting) => {
        const name = names.get(setting.app) ?? setting.app;
        return (
          <SettingsRow
            control={
              <Switch
                aria-label={t("appToggleLabel", { app: name })}
                checked={setting.enabled}
                disabled={save.isPending}
                onCheckedChange={(enabled) => save.mutate({ ...setting, enabled })}
              />
            }
            key={setting.app}
            label={<RowText title={name} />}
          />
        );
      })}
      {save.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {save.error.message}
        </p>
      )}
    </>
  );
}

export function TelegramAppSwitches({ linked }: { linked: boolean }) {
  const t = useTranslations("telegramLink");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h3 className="pb-1.5 font-semibold text-muted-foreground text-sm">
        {linked ? t("appsLinked") : t("appsBeforeLink")}
      </h3>
      <TelegramSwitchList />
    </div>
  );
}
