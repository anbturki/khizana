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
import type { SentDetail } from "@/features/mailbox/api";
import { useSentMessage } from "@/features/mailbox/hooks";
import { SectionTitle } from "./screen";
import { SentActions } from "./sent-actions";

export interface SentSheetProps {
  readonly messageId: string;
  readonly onClose: () => void;
}

// The vendored sheet keeps its border; on a phone it takes the full width.
const CONTENT_CLASS = "w-full gap-0 bg-card p-0 shadow-(--shadow-float) sm:max-w-xl";

/** `?sent=<id>`: one sent message in a side sheet over the Sent list. */
export function SentSheet({ messageId, onClose }: SentSheetProps) {
  const t = useTranslations("mailbox.sentMessage");
  const message = useSentMessage(messageId);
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
        {message.data === undefined ? null : <SentView detail={message.data} onClose={onClose} />}
      </SheetContent>
    </SheetRoot>
  );
}

function Recipients({ label, list }: { label: string; list: readonly string[] }) {
  if (list.length === 0) return null;
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-all">{list.join(", ")}</dd>
    </>
  );
}

function SentView({ detail, onClose }: { detail: SentDetail; onClose: () => void }) {
  const t = useTranslations("mailbox.sentMessage");
  const format = useFormatter();
  const { message, body } = detail;
  const sent = format.dateTime(new Date(message.sentAt), {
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
          <Recipients label={t("to")} list={message.to} />
          <Recipients label={t("cc")} list={message.cc} />
          <Recipients label={t("bcc")} list={message.bcc} />
          <dt className="text-muted-foreground">{t("sentAt")}</dt>
          <dd>{sent}</dd>
          <dt className="text-muted-foreground">{t("delivery")}</dt>
          <dd>{t("counts", { accepted: message.accepted, rejected: message.rejected })}</dd>
        </dl>
      </SheetHeader>
      <SheetBody className="mx-0 gap-5 px-5 pb-6">
        <section className="flex flex-col gap-2">
          <SectionTitle>{t("body")}</SectionTitle>
          {body.text === "" ? (
            <p className="text-muted-foreground text-sm">{t("noText")}</p>
          ) : (
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">
              {body.text}
            </pre>
          )}
          {message.truncated ? (
            <p className="text-muted-foreground text-xs">{t("truncated")}</p>
          ) : null}
        </section>
        <SentActions messageId={message.id} onDeleted={onClose} />
      </SheetBody>
    </>
  );
}
