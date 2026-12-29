"use client";

import { cn } from "@anbase/ui";
import { useFormatter, useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { SentItem } from "@/features/mailbox/api";
import { MAILBOX_SURFACE } from "./tone";

export interface SentListProps {
  readonly messages: readonly SentItem[];
  readonly onOpen: (messageId: string) => void;
}

/** Newest first, as the api answers; each row opens the sent message in place. */
export function SentList({ messages, onOpen }: SentListProps) {
  return (
    <ul className="flex flex-col gap-1.5">
      {messages.map((message) => (
        <SentRow key={message.id} message={message} onOpen={onOpen} />
      ))}
    </ul>
  );
}

function SentRow({ message, onOpen }: { message: SentItem; onOpen: (id: string) => void }) {
  const t = useTranslations("mailbox.sent");
  const format = useFormatter();
  const subject = message.subject === "" ? t("noSubject") : message.subject;
  const sent = format.dateTime(new Date(message.sentAt), {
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
        <time className="text-muted-foreground text-xs" dateTime={message.sentAt}>
          {sent}
        </time>
        <span className="truncate text-muted-foreground text-xs">
          {t("to", { to: message.to.join(", ") })}
        </span>
        <span className="justify-self-end text-muted-foreground text-xs">
          {t("counts", { accepted: message.accepted, rejected: message.rejected })}
        </span>
      </button>
    </li>
  );
}
