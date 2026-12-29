"use client";

import { Button } from "@anbase/components";
import { useTranslations } from "next-intl";
import { INSTALL_STATES, useInstallApp } from "@/features/pwa/install";
import { RowText, SettingsRow } from "../settings-row";

const [INSTALLED, PROMPTABLE, IOS] = INSTALL_STATES;

/** Installing Khizana on this device: a button where the browser offers it, the steps on an iPhone. */
export function InstallAppRow() {
  const t = useTranslations("settings.general.install");
  const { state, install } = useInstallApp();
  if (state === INSTALLED) {
    return <SettingsRow label={<RowText detail={t("installedDetail")} title={t("title")} />} />;
  }
  if (state === PROMPTABLE) {
    return (
      <SettingsRow
        control={
          <Button onClick={install} type="button">
            {t("button")}
          </Button>
        }
        label={<RowText detail={t("detail")} title={t("title")} />}
      />
    );
  }
  if (state === IOS) {
    return <SettingsRow label={<RowText detail={t("iosDetail")} title={t("title")} />} />;
  }
  return null;
}
