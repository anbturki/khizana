"use client";

import { CopyButton } from "@anbase/components";
import { useTranslations } from "next-intl";
import {
  DNS_PURPOSES,
  type DnsPurpose,
  type DnsRecord,
  requiredRecords,
} from "@/features/mailbox/dns-records";
import { SectionTitle } from "./screen";

/** What the domain must resolve before it receives and sends. */
export function DnsRecordList({ domain }: { domain: string }) {
  const t = useTranslations("mailbox.records");
  const records = requiredRecords(domain);
  return (
    <section aria-label={t("title")} className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
      <SectionTitle>{t("title")}</SectionTitle>
      <p className="text-muted-foreground text-xs">{t("notWritten")}</p>
      {DNS_PURPOSES.map((purpose) => (
        <RecordGroup
          key={purpose}
          purpose={purpose}
          records={records.filter((record) => record.purpose === purpose)}
        />
      ))}
    </section>
  );
}

function RecordGroup({ purpose, records }: { purpose: DnsPurpose; records: readonly DnsRecord[] }) {
  const t = useTranslations("mailbox.records");
  return (
    <div className="flex flex-col gap-1">
      <h4 className="font-medium text-xs">{t(purpose)}</h4>
      <ul className="flex flex-col gap-1">
        {records.map((record) => (
          <RecordRow key={`${record.type}:${record.name}:${record.value}`} record={record} />
        ))}
      </ul>
    </div>
  );
}

function RecordRow({ record }: { record: DnsRecord }) {
  const t = useTranslations("mailbox.records");
  const value = record.prefixOnly ? t("startsWith", { value: record.value }) : record.value;
  return (
    <li className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-2 gap-y-0.5 rounded-md bg-card px-2 py-1 text-xs md:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1fr)]">
      <span className="font-medium font-mono text-muted-foreground">{record.type}</span>
      <CopyableValue label={t("copyName")} text={record.name} />
      <span className="col-start-2 md:col-start-auto">
        <CopyableValue label={t("copyValue")} shown={value} text={record.value} />
      </span>
    </li>
  );
}

interface CopyableValueProps {
  readonly text: string;
  readonly label: string;
  readonly shown?: string;
}

function CopyableValue({ text, label, shown }: CopyableValueProps) {
  const t = useTranslations("mailbox.records");
  return (
    <span className="flex min-w-0 items-center gap-1">
      <span className="min-w-0 flex-1 break-all font-mono">{shown ?? text}</span>
      <CopyButton copiedLabel={t("copied")} iconOnly label={label} text={text} />
    </span>
  );
}
