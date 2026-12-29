"use client";

import { Button } from "@anbase/components";
import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useAddresses, useSentMessages } from "@/features/mailbox/hooks";
import { MAILBOX_PARAMS, readSentId } from "@/features/mailbox/params";
import { sendableAddresses } from "@/features/mailbox/sending";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { isOverlayOpen } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { ComposeDialog } from "./compose-dialog";
import { Screen, ScreenHead } from "./screen";
import { SentList } from "./sent-list";
import { SentSheet } from "./sent-sheet";
import { MAILBOX_TONE } from "./tone";

export function SentScreen() {
  const t = useTranslations("mailbox.sent");
  const { user } = useWorkspace();
  const addresses = useAddresses();
  const detail = useOverlay(MAILBOX_PARAMS.sent);
  const compose = useOverlay(MAILBOX_PARAMS.compose);
  const sentId = readSentId(detail.params);
  const composing =
    isOverlayOpen(compose.params, MAILBOX_PARAMS.compose) && addresses.data !== undefined;
  const senders = sendableAddresses(addresses.data?.addresses ?? [], user.id);
  return (
    <Screen>
      <ScreenHead
        actions={
          <Button
            className={MAILBOX_TONE.strong}
            onClick={() => compose.open()}
            size="sm"
            type="button"
          >
            {t("compose")}
          </Button>
        }
        title={t("title")}
      />
      <SentBody onOpen={detail.open} />
      {sentId === null ? null : (
        <SentSheet key={sentId} messageId={sentId} onClose={detail.close} />
      )}
      {composing ? (
        <ComposeDialog
          onClose={compose.close}
          onView={(id) => compose.swapTo(MAILBOX_PARAMS.sent, id)}
          senders={senders}
        />
      ) : null}
    </Screen>
  );
}

function SentBody({ onOpen }: { onOpen: (messageId: string) => void }) {
  const t = useTranslations("mailbox.sent");
  const sent = useSentMessages();
  if (sent.isPending) return <LoadingRegion label={t("loading")} />;
  if (sent.isError) return <ErrorRegion error={sent.error} onRetry={() => sent.refetch()} />;
  if (sent.data.messages.length === 0) {
    return <EmptyRegion description={t("emptyText")} title={t("emptyTitle")} />;
  }
  return <SentList messages={sent.data.messages} onOpen={onOpen} />;
}
