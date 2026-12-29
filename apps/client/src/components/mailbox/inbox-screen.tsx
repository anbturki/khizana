"use client";

import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { type AgentGroup, filterMessages, groupByAgent } from "@/features/mailbox/agents";
import type { AddressItem } from "@/features/mailbox/api";
import { useAddresses, useMessages } from "@/features/mailbox/hooks";
import { type InboxFilters, MAILBOX_PARAMS, readMessageId } from "@/features/mailbox/params";
import { useInboxUrl } from "@/features/mailbox/use-inbox-url";
import { useOverlay } from "@/lib/use-overlay";
import { InboxFilterBar } from "./inbox-filter-bar";
import { MessageList } from "./message-list";
import { MessageSheet } from "./message-sheet";
import { Screen, ScreenHead } from "./screen";

/** Keeps only the filters naming something this workspace has; anything else in the URL is ignored. */
function knownFilters(
  filters: InboxFilters,
  agents: readonly AgentGroup[],
  addresses: readonly AddressItem[],
): InboxFilters {
  const agentKnown = agents.some((agent) => agent.id === filters.agent);
  const addressKnown = addresses.some((address) => address.id === filters.address);
  const domainKnown = addresses.some((address) => address.domain === filters.domain);
  return {
    agent: agentKnown ? filters.agent : null,
    address: addressKnown ? filters.address : null,
    domain: domainKnown ? filters.domain : null,
  };
}

export function InboxScreen() {
  const t = useTranslations("mailbox.inbox");
  const addresses = useAddresses();
  const detail = useOverlay(MAILBOX_PARAMS.message);
  const messageId = readMessageId(detail.params);
  if (addresses.isPending) return <LoadingRegion label={t("loading")} />;
  if (addresses.isError) {
    return <ErrorRegion error={addresses.error} onRetry={() => addresses.refetch()} />;
  }
  return (
    <>
      <Inbox addresses={addresses.data.addresses} onOpen={detail.open} />
      {messageId === null ? null : (
        <MessageSheet
          addresses={addresses.data.addresses}
          key={messageId}
          messageId={messageId}
          onClose={detail.close}
        />
      )}
    </>
  );
}

interface InboxProps {
  readonly addresses: readonly AddressItem[];
  readonly onOpen: (messageId: string) => void;
}

function Inbox({ addresses, onOpen }: InboxProps) {
  const t = useTranslations("mailbox.inbox");
  const url = useInboxUrl();
  const agents = groupByAgent(addresses);
  const filters = knownFilters(url.filters, agents, addresses);
  const messages = useMessages(filters.address);
  const shown = filterMessages(messages.data?.messages ?? [], addresses, filters);
  const filtered = filters.agent !== null || filters.address !== null || filters.domain !== null;

  return (
    <Screen>
      <ScreenHead title={t("title")} />
      {addresses.length === 0 ? null : (
        <InboxFilterBar
          addresses={addresses}
          agents={agents}
          filters={filters}
          onChange={url.setFilter}
        />
      )}
      {messages.isPending ? <LoadingRegion label={t("loading")} /> : null}
      {messages.isError ? (
        <ErrorRegion error={messages.error} onRetry={() => messages.refetch()} />
      ) : null}
      {messages.isSuccess && shown.length === 0 ? (
        <EmptyRegion
          description={filtered ? t("noMatchText") : t("emptyText")}
          title={filtered ? t("noMatchTitle") : t("emptyTitle")}
        />
      ) : null}
      {shown.length === 0 ? null : (
        <MessageList addresses={addresses} messages={shown} onOpen={onOpen} />
      )}
    </Screen>
  );
}
