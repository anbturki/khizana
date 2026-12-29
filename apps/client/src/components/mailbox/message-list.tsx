"use client";

import { cn } from "@anbase/ui";
import { Paperclip } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { AddressItem, MessageItem } from "@/features/mailbox/api";
import { MAILBOX_SURFACE } from "./tone";

export interface MessageListProps {
  readonly messages: readonly MessageItem[];
  readonly addresses: readonly AddressItem[];
  readonly onOpen: (messageId: string) => void;
}

/** Newest first, as the api answers; each row opens the message in place. */
export function MessageList({ messages, addresses, onOpen }: MessageListProps) {
  const owners = new Map(addresses.map((address) => [address.id, address.ownerLabel]));
  return (
    <ul className="flex flex-col gap-1.5">
      {messages.map((message) => (
        <MessageRow
          agent={owners.get(message.addressId) ?? null}
          key={message.id}
          message={message}
          onOpen={onOpen}
        />
      ))}
    </ul>
  );
}

interface MessageRowProps {
  readonly message: MessageItem;
  readonly agent: string | null;
  readonly onOpen: (messageId: string) => void;
}

function MessageRow({ message, agent, onOpen }: MessageRowProps) {
  const t = useTranslations("mailbox.inbox");
  const format = useFormatter();
  const subject = message.subject === "" ? t("noSubject") : message.subject;
  const received = format.dateTime(new Date(message.receivedAt), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <li>
      <button
        className={cn(
          "grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 px-3 py-2 text-start hover:bg-muted",
          MAILBOX_SURFACE.row,
          FOCUS_RING,
        )}
        onClick={() => onOpen(message.id)}
        type="button"
      >
        <span className="truncate font-medium text-sm">{subject}</span>
        <time className="text-muted-foreground text-xs" dateTime={message.receivedAt}>
          {received}
        </time>
        <span className="truncate text-muted-foreground text-xs">
          {t("fromTo", { from: message.from, to: message.to })}
        </span>
        <span className="flex items-center gap-1 justify-self-end text-muted-foreground text-xs">
          {message.attachmentCount === 0 ? null : (
            <>
              <Paperclip aria-hidden className="size-3" />
              <span className="sr-only">{t("attachments")}</span>
              {message.attachmentCount}
            </>
          )}
          {agent === null ? null : <span className="truncate">{agent}</span>}
        </span>
      </button>
    </li>
  );
}
