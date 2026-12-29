"use client";

import { Button, CopyButton } from "@anbase/components";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import type { IssuedTelegramCode } from "@/features/integrations/api";
import { useTelegramLink } from "@/features/integrations/hooks";
import {
  botNameFromDeepLink,
  formatClock,
  TELEGRAM_LINK_POLL_MS,
} from "@/features/integrations/link-code";
import { useSecondsLeft } from "@/features/integrations/use-seconds-left";
import { LinkSteps } from "./link-steps";

function CommandToSend({ command, secondsLeft }: { command: string; secondsLeft: number }) {
  const t = useTranslations("telegramLink");
  return (
    <div className="flex flex-col gap-2 pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-xl bg-card px-4 py-3 font-mono text-base" dir="ltr">
          {command}
        </code>
        <CopyButton copiedLabel={t("copied")} iconOnly label={t("copyCommand")} text={command} />
      </div>
      <p className="text-muted-foreground text-sm">
        {t("expiresIn", { time: formatClock(secondsLeft) })}
      </p>
    </div>
  );
}

export interface LinkCodeSessionProps {
  readonly issued: IssuedTelegramCode;
  readonly issuing: boolean;
  readonly onNewCode: () => void;
}

/** One issued code: counts down, and asks for the link every few seconds until it expires. */
export function LinkCodeSession({ issued, issuing, onNewCode }: LinkCodeSessionProps) {
  const t = useTranslations("telegramLink");
  const secondsLeft = useSecondsLeft(issued.expiresAt);
  const live = secondsLeft > 0;
  useTelegramLink(live ? TELEGRAM_LINK_POLL_MS : false);
  const command = t("command", { code: issued.code });
  const code = live ? (
    <CommandToSend command={command} secondsLeft={secondsLeft} />
  ) : (
    <p className="pt-1 text-foreground text-sm" role="status">
      {t("expired")}
    </p>
  );
  const deepLink = live ? issued.deepLink : null;
  const bot = botNameFromDeepLink(issued.deepLink);
  const progress = live ? (
    <p
      aria-live="polite"
      className="flex items-center gap-2 pt-1 font-medium text-sm"
      role="status"
    >
      <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
      {t("status.connecting", { bot: bot ?? "" })}
    </p>
  ) : null;

  return (
    <>
      <LinkSteps bot={bot} code={code} progress={progress} />
      <div className="flex flex-wrap gap-2.5">
        {deepLink === null ? null : (
          <Button asChild rounded="xl">
            <a href={deepLink} rel="noopener noreferrer" target="_blank">
              {t("openTelegram")}
              <span className="sr-only">{t("newTab")}</span>
            </a>
          </Button>
        )}
        <Button
          disabled={issuing}
          onClick={onNewCode}
          rounded="xl"
          type="button"
          variant={live ? "secondary" : "solid"}
        >
          {t("newCode")}
        </Button>
      </div>
    </>
  );
}
