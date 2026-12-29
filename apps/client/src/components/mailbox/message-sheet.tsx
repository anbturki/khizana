"use client";

import {
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetRoot,
  SheetTitle,
} from "@anbase/components";
import { useFormatter, useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { AddressItem, MessageDetail } from "@/features/mailbox/api";
import { useMessage } from "@/features/mailbox/hooks";
import { MessageActions } from "./message-actions";
import { MessageBody } from "./message-body";
import { MessageExtract } from "./message-extract";

export interface MessageSheetProps {
  readonly messageId: string;
  readonly addresses: readonly AddressItem[];
  readonly onClose: () => void;
}

// The vendored sheet keeps its border; on a phone it takes the full width.
const CONTENT_CLASS = "w-full gap-0 bg-card p-0 shadow-(--shadow-float) sm:max-w-xl";

/** `?message=<id>`: one message in a side sheet over the Inbox. */
export function MessageSheet({ messageId, addresses, onClose }: MessageSheetProps) {
  const t = useTranslations("mailbox.message");
  const message = useMessage(messageId);
  return (
    <SheetRoot onOpenChange={(open) => open || onClose()} open>
      <SheetContent aria-describedby={undefined} className={CONTENT_CLASS} side="right">
        {message.isPending ? <LoadingRegion label={t("loading")} /> : null}
        {message.isError ? (
          <>
            <SheetTitle className="sr-only">{t("title")}</SheetTitle>
            <ErrorRegion error={message.error} onRetry={() => message.refetch()} />
          </>
        ) : null}
        {message.data === undefined ? null : (
          <MessageView addresses={addresses} detail={message.data} onClose={onClose} />
        )}
      </SheetContent>
    </SheetRoot>
  );
}

interface MessageViewProps {
  readonly detail: MessageDetail;
  readonly addresses: readonly AddressItem[];
  readonly onClose: () => void;
}

function MessageView({ detail, addresses, onClose }: MessageViewProps) {
  const t = useTranslations("mailbox.message");
  const format = useFormatter();
  const { message, body } = detail;
  const agent = addresses.find((address) => address.id === message.addressId)?.ownerLabel;
  const received = format.dateTime(new Date(message.receivedAt), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <>
      <SheetHeader className="gap-1.5 px-5 pt-6 pr-12">
        <SheetTitle className="break-words font-semibold text-lg leading-tight">
          {message.subject === "" ? t("noSubject") : message.subject}
        </SheetTitle>
        <SheetDescription className="sr-only">{t("description")}</SheetDescription>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-sm">
          <dt className="text-muted-foreground">{t("from")}</dt>
          <dd className="break-all">{message.from}</dd>
          <dt className="text-muted-foreground">{t("to")}</dt>
          <dd className="break-all">{message.to}</dd>
          <dt className="text-muted-foreground">{t("received")}</dt>
          <dd>{received}</dd>
          {agent === undefined ? null : (
            <>
              <dt className="text-muted-foreground">{t("agent")}</dt>
              <dd className="truncate">{agent}</dd>
            </>
          )}
        </dl>
      </SheetHeader>
      <SheetBody className="mx-0 gap-5 px-5 pb-6">
        <MessageExtract messageId={message.id} />
        <MessageBody attachments={message.attachments} body={body} truncated={message.truncated} />
        <MessageActions messageId={message.id} onDeleted={onClose} />
      </SheetBody>
    </>
  );
}
