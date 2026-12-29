"use client";

import { Button } from "@anbase/components";
import { TELEGRAM_LINK_LIMITS, TELEGRAM_LINK_STATUSES } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useIssueTelegramCode, useTelegramLink } from "@/features/integrations/hooks";
import { SETTINGS_VIEW, type SettingsView } from "@/features/settings/sections";
import { useFocusOnChange } from "@/lib/use-focus-on-change";
import { LinkCodeSession } from "./link-code-session";
import { LinkSteps } from "./link-steps";
import { TelegramAppSwitches } from "./telegram-app-switches";
import { TelegramLinked } from "./telegram-linked";
import { TelegramPaneHeader } from "./telegram-pane-header";

const MINUTE_MS = 60_000;
const CODE_TTL_MINUTES = TELEGRAM_LINK_LIMITS.codeTtlMs / MINUTE_MS;

function LinkFlow() {
  const t = useTranslations("telegramLink");
  const issue = useIssueTelegramCode();
  const getCode = () => issue.mutate();

  return (
    <>
      {issue.data === undefined ? (
        <>
          <LinkSteps bot={null} code={null} />
          <Button
            className="self-start"
            disabled={issue.isPending}
            onClick={getCode}
            rounded="xl"
            type="button"
          >
            {issue.isPending ? t("gettingCode") : t("getCode")}
          </Button>
        </>
      ) : (
        <LinkCodeSession
          issued={issue.data}
          issuing={issue.isPending}
          key={issue.data.code}
          onNewCode={getCode}
        />
      )}
      {issue.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {issue.error.message}
        </p>
      )}
    </>
  );
}

/** ?settings=telegram: link a chat with a one-time code, or see and remove the link. */
export function TelegramLinkPane({ onSelect }: { onSelect: (view: SettingsView) => void }) {
  const t = useTranslations("telegramLink");
  const settings = useTranslations("settings");
  const states = useTranslations("states");
  const link = useTelegramLink();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useFocusOnChange(link.data?.status, headingRef);

  const linked = link.data?.status === TELEGRAM_LINK_STATUSES.linked;
  const unavailable = link.data?.status === TELEGRAM_LINK_STATUSES.unavailable;
  const integrationsLabel = settings(`sections.${SETTINGS_VIEW.integrations}`);
  const title = linked ? t("linkedTitle") : t("title");
  const description = paneDescription();

  function paneDescription(): string {
    if (unavailable) return t("unavailable");
    if (linked) return t("linkedDescription");
    return t("description", { minutes: CODE_TTL_MINUTES });
  }

  return (
    <section aria-labelledby={headingId} className="flex min-h-0 flex-1 flex-col gap-5">
      <TelegramPaneHeader
        backLabel={settings("backTo", { section: integrationsLabel })}
        description={description}
        headingId={headingId}
        headingRef={headingRef}
        onBack={() => onSelect(SETTINGS_VIEW.integrations)}
        title={title}
      />
      <TelegramLinkBody link={link} loadingLabel={states("loading")} />
      {link.data === undefined || unavailable ? null : <TelegramAppSwitches linked={linked} />}
    </section>
  );
}

function TelegramLinkBody({
  link,
  loadingLabel,
}: {
  link: ReturnType<typeof useTelegramLink>;
  loadingLabel: string;
}) {
  if (link.isPending) return <LoadingRegion label={loadingLabel} />;
  if (link.isError) return <ErrorRegion error={link.error} onRetry={() => link.refetch()} />;
  if (link.data.status === TELEGRAM_LINK_STATUSES.linked) {
    return <TelegramLinked linkedAt={link.data.linkedAt} username={link.data.username} />;
  }
  return link.data.status === TELEGRAM_LINK_STATUSES.notLinked ? <LinkFlow /> : null;
}
