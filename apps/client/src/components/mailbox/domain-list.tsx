"use client";

import { cn } from "@anbase/ui";
import { DOMAIN_VERIFICATIONS } from "@khizana/mini-app-mailbox";
import { useFormatter, useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { DomainItem } from "@/features/mailbox/api";
import { needsRecords } from "@/features/mailbox/dns-records";
import { useDomains } from "@/features/mailbox/hooks";
import { DnsRecordList } from "./dns-record-list";
import { DomainActions } from "./domain-actions";
import { MAILBOX_SURFACE, MAILBOX_TONE } from "./tone";

const [PENDING] = DOMAIN_VERIFICATIONS;

export function DomainList({ canManage }: { canManage: boolean }) {
  const t = useTranslations("mailbox.domains");
  const domains = useDomains();
  if (domains.isPending) return <LoadingRegion label={t("loading")} />;
  if (domains.isError) {
    return <ErrorRegion error={domains.error} onRetry={() => domains.refetch()} />;
  }
  if (domains.data.domains.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center py-6 text-center text-muted-foreground text-sm">
        {canManage ? t("emptyOwner") : t("empty")}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {domains.data.domains.map((domain) => (
        <DomainRow canManage={canManage} domain={domain} key={domain.name} />
      ))}
    </ul>
  );
}

function Chip({ children, tone }: { children: string; tone: string }) {
  return <span className={cn("rounded px-1.5 py-0.5 text-xs", tone)}>{children}</span>;
}

function VerificationChip({ domain }: { domain: DomainItem }) {
  const t = useTranslations("mailbox.domains");
  if (domain.verification === PENDING) {
    return <Chip tone="bg-muted text-muted-foreground">{t("pending")}</Chip>;
  }
  return <Chip tone={MAILBOX_TONE.soft}>{t("verified")}</Chip>;
}

function ReadinessLine({ domain }: { domain: DomainItem }) {
  const t = useTranslations("mailbox.domains");
  const format = useFormatter();
  const receiving = domain.inboundReady ? t("inboundReady") : t("inboundNotReady");
  const sending = domain.sendingReady ? t("sendingReady") : t("sendingNotReady");
  const checkedAt = domain.checkedAt;
  const time = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const checked =
    checkedAt === null ? t("neverChecked") : t("checkedAt", { time: time(checkedAt) });
  return (
    <span className="text-muted-foreground text-xs">
      {receiving} · {sending} · {checked}
    </span>
  );
}

function DomainRow({ domain, canManage }: { domain: DomainItem; canManage: boolean }) {
  const t = useTranslations("mailbox.domains");
  return (
    <li className={cn("flex min-w-0 flex-col gap-2 px-3 py-2", MAILBOX_SURFACE.row)}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate font-mono text-sm">{domain.name}</span>
            <VerificationChip domain={domain} />
            {domain.isDefault ? <Chip tone={MAILBOX_TONE.soft}>{t("default")}</Chip> : null}
          </span>
          <ReadinessLine domain={domain} />
        </div>
        {canManage ? <DomainActions domain={domain} /> : null}
      </div>
      {needsRecords(domain) ? <DnsRecordList domain={domain.name} /> : null}
    </li>
  );
}
