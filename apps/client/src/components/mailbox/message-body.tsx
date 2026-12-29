"use client";

import type { Attachment } from "@khizana/mini-app-mailbox";
import { ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { MessageDetail } from "@/features/mailbox/api";
import { SectionTitle } from "./screen";

export interface MessageBodyProps {
  readonly body: MessageDetail["body"];
  readonly truncated: boolean;
  readonly attachments: readonly Attachment[];
}

/** The sender's text, shown as plain text only; the html part is never rendered. */
export function MessageBody({ body, truncated, attachments }: MessageBodyProps) {
  const t = useTranslations("mailbox.message");
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle>{t("body")}</SectionTitle>
      <p
        className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-muted-foreground text-xs"
        role="note"
      >
        <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{t("untrusted")}</span>
      </p>
      {body.text === "" ? (
        <p className="text-muted-foreground text-sm">{t("noText")}</p>
      ) : (
        <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">
          {body.text}
        </pre>
      )}
      {truncated ? <p className="text-muted-foreground text-xs">{t("truncated")}</p> : null}
      {attachments.length === 0 ? null : <Attachments attachments={attachments} />}
    </section>
  );
}

// Mail can name two attachments alike, so a repeat gets a running number in its key.
function keyed(attachments: readonly Attachment[]) {
  const seen = new Map<string, number>();
  return attachments.map((attachment) => {
    const signature = `${attachment.filename}:${attachment.contentType}:${attachment.size}`;
    const count = (seen.get(signature) ?? 0) + 1;
    seen.set(signature, count);
    return { attachment, key: `${signature}:${count}` };
  });
}

function Attachments({ attachments }: { attachments: readonly Attachment[] }) {
  const t = useTranslations("mailbox.message");
  return (
    <div className="flex flex-col gap-1 pt-2">
      <SectionTitle>{t("attachments")}</SectionTitle>
      <p className="text-muted-foreground text-xs">{t("attachmentsNotKept")}</p>
      <ul className="flex flex-col gap-0.5 text-sm">
        {keyed(attachments).map(({ attachment, key }) => (
          <li className="flex min-w-0 gap-2" key={key}>
            <span className="min-w-0 flex-1 truncate">{attachment.filename}</span>
            <span className="text-muted-foreground text-xs">
              {t("attachmentMeta", { type: attachment.contentType, size: attachment.size })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
