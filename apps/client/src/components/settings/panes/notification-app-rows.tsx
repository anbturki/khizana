"use client";

import { Switch } from "@anbase/components";
import {
  ALL_CATEGORIES_SCOPE,
  NOTIFICATION_CATEGORIES,
  type NotificationSettingScope,
} from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import type { ChannelSetting } from "@/features/notifications/api";
import { RowText, SettingsRow } from "../settings-row";

export interface NotificationAppRowsProps {
  readonly app: string;
  readonly name: string;
  readonly settings: readonly ChannelSetting[];
  readonly disabled: boolean;
  readonly onChange: (setting: ChannelSetting) => void;
}

/** One row for the whole app, then one per kind of notification, each with its channel switches. */
export function NotificationAppRows({
  app,
  name,
  settings,
  disabled,
  onChange,
}: NotificationAppRowsProps) {
  const t = useTranslations("settings.notifications");
  const scopes: readonly NotificationSettingScope[] = [
    ALL_CATEGORIES_SCOPE,
    ...NOTIFICATION_CATEGORIES,
  ];

  return scopes.map((scope) => {
    const ofScope = settings.filter((setting) => setting.category === scope);
    const isApp = scope === ALL_CATEGORIES_SCOPE;
    const title = isApp ? name : t(`categories.${scope}`);
    return (
      <SettingsRow
        control={ofScope.map((setting) => {
          const channel = t(`channels.${setting.channel}`);
          const label = isApp
            ? t("toggleLabel", { app: name, channel })
            : t("toggleCategoryLabel", { app: name, category: title, channel });
          return (
            <span
              className="flex items-center gap-2 text-muted-foreground text-sm"
              key={setting.channel}
            >
              {channel}
              <Switch
                aria-label={label}
                checked={setting.enabled}
                disabled={disabled}
                onCheckedChange={(enabled) => onChange({ ...setting, enabled })}
              />
            </span>
          );
        })}
        key={`${app}:${scope}`}
        label={isApp ? <RowText title={title} /> : <RowText detail={name} title={title} />}
      />
    );
  });
}
