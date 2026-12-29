"use client";

import { Button, Card, CardDescription, CardFooter, CardHeader } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { LoadingRegion } from "@/components/states/loading-region";
import { useUnsubscribe, useUnsubscribePreview } from "@/features/notifications/hooks";
import {
  UNSUBSCRIBE_OUTCOME,
  type UnsubscribeOutcome,
  unsubscribeOutcome,
} from "./unsubscribe-outcome";

const ACTION_LABELS: Partial<Record<UnsubscribeOutcome, string>> = {
  ready: "confirm",
  limited: "retry",
  failed: "retry",
};
const PENDING_LABEL = "confirming";
// The copy is an ICU select on the channel; a value it has no branch for reads as plain "messages",
// which is what a link shows when its preview could not be read.
const ANY_CHANNEL = "other";

/** Asks before unsubscribing: only the button acts, never opening the link. */
export function UnsubscribeCard({ token }: { token: string | null }) {
  const t = useTranslations("unsubscribe");
  const states = useTranslations("states");
  const unsubscribe = useUnsubscribe();
  const preview = useUnsubscribePreview(token);
  const outcome = unsubscribeOutcome({
    token,
    isSuccess: unsubscribe.isSuccess,
    error: unsubscribe.error,
  });
  const settled = outcome !== UNSUBSCRIBE_OUTCOME.ready;
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (settled) titleRef.current?.focus();
  }, [settled]);

  function confirm() {
    if (token !== null) unsubscribe.mutate(token);
  }

  const action = ACTION_LABELS[outcome];
  const label = unsubscribe.isPending ? PENDING_LABEL : action;
  const channel = preview.data?.channel ?? ANY_CHANNEL;
  const checking = token !== null && preview.isPending;

  if (checking) {
    return (
      <Card className="w-full max-w-sm">
        <LoadingRegion label={states("loading")} />
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader aria-live="polite">
        <h1 className="font-semibold text-lg outline-none" ref={titleRef} tabIndex={-1}>
          {t(`${outcome}.title`, { channel })}
        </h1>
        <CardDescription>{t(`${outcome}.description`, { channel })}</CardDescription>
      </CardHeader>
      {label === undefined ? null : (
        <CardFooter>
          <Button
            className="w-full"
            disabled={unsubscribe.isPending}
            onClick={confirm}
            type="button"
          >
            {t(label)}
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
