"use client";

import { Button } from "@anbase/components";
import { TELEGRAM_LINK_STATUSES } from "@khizana/shared/host";
import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { APP_TONES } from "@/features/apps/appearance";
import { useTelegramLink } from "@/features/integrations/hooks";
import type { IntegrationBadge } from "./integration-row";
import { IntegrationRow } from "./integration-row";

function TelegramDetail() {
  const t = useTranslations("integrations.telegram");
  const link = useTelegramLink();
  if (link.isPending) return t("checking");
  if (link.isError) return t("statusError");
  if (link.data.status !== TELEGRAM_LINK_STATUSES.linked) return t("notLinkedDetail");
  if (link.data.username === null) return t("linkedChat");
  return t("linkedAs", { username: link.data.username });
}

export function TelegramIntegrationRow({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("integrations");
  const status = useTelegramLink().data?.status;
  const linked = status === TELEGRAM_LINK_STATUSES.linked;
  if (status === TELEGRAM_LINK_STATUSES.unavailable) return null;
  const badge: IntegrationBadge = linked
    ? { label: t("status.linked"), tone: "success" }
    : { label: t("status.notLinked"), tone: "neutral" };
  const action = (
    <Button onClick={onOpen} rounded="xl" type="button" variant={linked ? "secondary" : "solid"}>
      {linked ? t("manage") : t("telegram.link")}
    </Button>
  );

  return (
    <IntegrationRow
      action={action}
      badge={status === undefined ? undefined : badge}
      detail={<TelegramDetail />}
      icon={Send}
      name={t("telegram.name")}
      tone={APP_TONES.indigo}
    />
  );
}

/** A phone's one call to action under the list, as the rows carry no buttons there. */
export function TelegramPhoneAction({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("integrations.telegram");
  const status = useTelegramLink().data?.status;
  if (status === TELEGRAM_LINK_STATUSES.unavailable) return null;
  const linked = status === TELEGRAM_LINK_STATUSES.linked;
  return (
    <Button className="mt-1 w-full md:hidden" onClick={onOpen} rounded="xl" size="lg" type="button">
      {linked ? t("manage") : t("link")}
    </Button>
  );
}
