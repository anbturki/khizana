"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LinkStep } from "./link-step";

export interface LinkStepsProps {
  /** The bot's handle, known once a code names it; null asks the member to search for the bot. */
  readonly bot: string | null;
  /** The message to send in step two; null before a code exists. */
  readonly code: ReactNode | null;
  /** The live state of step three; null before a code exists. */
  readonly progress?: ReactNode;
}

export function LinkSteps({ bot, code, progress }: LinkStepsProps) {
  const t = useTranslations("telegramLink.steps");
  const openDetail = bot === null ? t("open.detailNoBot") : t("open.detail", { bot });
  const sendDetail = code === null ? t("send.noCode") : t("send.detail");
  return (
    <ol className="flex flex-col gap-4.5 rounded-[1.125rem] bg-well p-5">
      <LinkStep detail={openDetail} number={1} title={t("open.title")} />
      <LinkStep detail={sendDetail} number={2} title={t("send.title")}>
        {code}
      </LinkStep>
      <LinkStep detail={t("wait.detail")} number={3} title={t("wait.title")}>
        {progress}
      </LinkStep>
    </ol>
  );
}
