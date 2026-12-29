"use client";

import { Badge } from "@anbase/components";
import { Send } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { GlyphTile } from "@/components/apps/glyph-tile";
import { RowText, SettingsRow } from "@/components/settings/settings-row";
import { APP_TONES } from "@/features/apps/appearance";
import { UnlinkTelegram } from "./unlink-telegram";

export interface TelegramLinkedProps {
  readonly username: string | null;
  readonly linkedAt: string;
}

export function TelegramLinked({ username, linkedAt }: TelegramLinkedProps) {
  const t = useTranslations("telegramLink");
  const integrations = useTranslations("integrations.telegram");
  const format = useFormatter();
  const title =
    username === null ? integrations("linkedChat") : integrations("linkedAs", { username });
  const since = t("linkedSince", {
    date: format.dateTime(new Date(linkedAt), { dateStyle: "medium" }),
  });

  return (
    <SettingsRow
      control={
        <>
          <Badge tone="success" variant="secondary">
            {t("status.connected")}
          </Badge>
          <UnlinkTelegram />
        </>
      }
      label={
        <>
          <GlyphTile icon={Send} size="rail" tone={APP_TONES.indigo} />
          <RowText detail={since} title={title} />
        </>
      }
    />
  );
}
