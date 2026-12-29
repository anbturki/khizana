"use client";

import { CopyButton } from "@anbase/components";
import { cn } from "@anbase/ui";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useExtracted } from "@/features/mailbox/hooks";
import { type MailLink, readMailLink } from "@/features/mailbox/links";
import { SectionTitle } from "./screen";
import { MAILBOX_SURFACE } from "./tone";

/** The codes and links the server pulled out of the message, so the body need not be read. */
export function MessageExtract({ messageId }: { messageId: string }) {
  const t = useTranslations("mailbox.message");
  const extracted = useExtracted(messageId);
  if (extracted.data === undefined) return null;
  const { codes, links } = extracted.data;
  if (codes.length === 0 && links.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl bg-muted/60 p-3">
      <SectionTitle>{t("extracted")}</SectionTitle>
      {codes.length === 0 ? null : (
        <ul aria-label={t("codes")} className="flex flex-wrap gap-2">
          {codes.map((code) => (
            <li className={cn("flex items-center gap-1 ps-3", MAILBOX_SURFACE.row)} key={code}>
              <span className="font-mono font-semibold text-base tracking-wider">{code}</span>
              <CopyButton copiedLabel={t("copied")} iconOnly label={t("copyCode")} text={code} />
            </li>
          ))}
        </ul>
      )}
      {links.length === 0 ? null : (
        <ul aria-label={t("links")} className="flex flex-col gap-1.5">
          {links.map((href) => (
            <LinkRow key={href} link={readMailLink(href)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LinkRow({ link }: { link: MailLink }) {
  const t = useTranslations("mailbox.message");
  return (
    <li className={cn("flex min-w-0 items-center gap-2 px-3 py-1.5", MAILBOX_SURFACE.row)}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-sm">{link.host ?? t("unknownHost")}</span>
        <span className="truncate text-muted-foreground text-xs">{link.href}</span>
      </div>
      <CopyButton copiedLabel={t("copied")} iconOnly label={t("copyLink")} text={link.href} />
      {link.openable ? (
        <a
          aria-label={t("openLink", { host: link.host ?? "" })}
          className={cn("rounded-md p-2 text-muted-foreground hover:text-foreground", FOCUS_RING)}
          href={link.href}
          rel="noopener noreferrer"
          target="_blank"
        >
          <ExternalLink aria-hidden className="size-4" />
        </a>
      ) : null}
    </li>
  );
}
