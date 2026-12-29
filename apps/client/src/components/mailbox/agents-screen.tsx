"use client";

import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { type AgentGroup, groupByAgent } from "@/features/mailbox/agents";
import { useAddresses } from "@/features/mailbox/hooks";
import { AddressRow } from "./address-row";
import { Screen, ScreenHead, SectionTitle } from "./screen";

/** Each connection with the addresses it requested; addresses are only ever requested over MCP. */
export function AgentsScreen() {
  const t = useTranslations("mailbox.agents");
  const addresses = useAddresses();
  if (addresses.isPending) return <LoadingRegion label={t("loading")} />;
  if (addresses.isError) {
    return <ErrorRegion error={addresses.error} onRetry={() => addresses.refetch()} />;
  }
  const agents = groupByAgent(addresses.data.addresses);
  if (agents.length === 0) {
    return <EmptyRegion description={t("emptyText")} title={t("emptyTitle")} />;
  }
  return (
    <Screen>
      <ScreenHead title={t("title")} />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-3">
        {agents.map((agent) => (
          <AgentSection agent={agent} key={agent.id} />
        ))}
      </div>
    </Screen>
  );
}

function AgentSection({ agent }: { agent: AgentGroup }) {
  const t = useTranslations("mailbox.agents");
  return (
    <section
      aria-label={agent.name}
      className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted/60 p-3"
    >
      <SectionTitle
        aside={
          <span className="text-muted-foreground text-xs">
            {t("count", { count: agent.addresses.length })}
          </span>
        }
      >
        <span className="font-semibold text-foreground text-sm">{agent.name}</span>
      </SectionTitle>
      <ul className="flex flex-col gap-1.5">
        {agent.addresses.map((address) => (
          <AddressRow address={address} key={address.id} />
        ))}
      </ul>
    </section>
  );
}
