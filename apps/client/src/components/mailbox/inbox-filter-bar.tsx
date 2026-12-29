"use client";

import { useTranslations } from "next-intl";
import type { AgentGroup } from "@/features/mailbox/agents";
import type { AddressItem } from "@/features/mailbox/api";
import {
  type InboxFilterParam,
  type InboxFilters,
  MAILBOX_PARAMS,
} from "@/features/mailbox/params";
import { FilterSelect } from "./filter-select";

export interface InboxFilterBarProps {
  readonly agents: readonly AgentGroup[];
  readonly addresses: readonly AddressItem[];
  readonly filters: InboxFilters;
  readonly onChange: (param: InboxFilterParam, value: string | null) => void;
}

export function InboxFilterBar({ agents, addresses, filters, onChange }: InboxFilterBarProps) {
  const t = useTranslations("mailbox.inbox");
  const domains = [...new Set(addresses.map((address) => address.domain))];
  const agentChoices = agents.map((agent) => ({ value: agent.id, label: agent.name }));
  const addressChoices = addresses.map((address) => ({
    value: address.id,
    label: address.address,
  }));
  const domainChoices = domains.map((domain) => ({ value: domain, label: domain }));
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2">
      <FilterSelect
        anyLabel={t("anyAgent")}
        choices={agentChoices}
        label={t("agent")}
        onChange={(value) => onChange(MAILBOX_PARAMS.agent, value)}
        value={filters.agent}
      />
      <FilterSelect
        anyLabel={t("anyAddress")}
        choices={addressChoices}
        label={t("address")}
        onChange={(value) => onChange(MAILBOX_PARAMS.address, value)}
        value={filters.address}
      />
      <FilterSelect
        anyLabel={t("anyDomain")}
        choices={domainChoices}
        label={t("domain")}
        onChange={(value) => onChange(MAILBOX_PARAMS.domain, value)}
        value={filters.domain}
      />
    </div>
  );
}
