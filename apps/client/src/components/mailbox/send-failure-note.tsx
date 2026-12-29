"use client";

import { useTranslations } from "next-intl";
import { readSendFailure, SEND_FAILURE, type SendFailure } from "@/features/mailbox/sending";

function useFailureText(failure: SendFailure): string {
  const t = useTranslations("mailbox.compose.failure");
  switch (failure.kind) {
    case SEND_FAILURE.rateLimited:
      if (failure.retryMinutes === null) return t("rateLimited");
      return t("rateLimitedFor", { minutes: failure.retryMinutes });
    case SEND_FAILURE.senderNotAllowed:
      return t("senderNotAllowed");
    case SEND_FAILURE.noneAccepted:
      return t("noneAccepted");
    case SEND_FAILURE.other:
      return failure.message;
  }
}

export function SendFailureNote({ error }: { error: Error }) {
  const text = useFailureText(readSendFailure(error));
  return (
    <p className="text-destructive text-sm" role="alert">
      {text}
    </p>
  );
}
