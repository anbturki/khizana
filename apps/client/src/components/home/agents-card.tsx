"use client";

import { Button } from "@anbase/components";
import { useFormatter, useTranslations } from "next-intl";
import { SurfaceSection } from "@/components/layout/surface-section";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { Connection } from "@/features/agents/api";
import { useConnections } from "@/features/agents/hooks";
import type { SettingsSection } from "@/features/settings/sections";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { StatFigure } from "./stat-figure";

const WRITE = "write" satisfies Connection["scopes"][number];

function accessSummaryKey(connections: readonly Connection[]): string {
  if (!connections.length) return "agentsNone";
  const anyWrites = connections.some((connection) => connection.scopes.includes(WRITE));
  return anyWrites ? "agentsReadWrite" : "agentsReadOnly";
}

function AgentsSummary() {
  const t = useTranslations("home");
  const states = useTranslations("states");
  const format = useFormatter();
  const { workspace } = useWorkspace();
  const connections = useConnections(workspace.id);

  if (connections.isPending) return <LoadingRegion label={states("loading")} />;
  if (connections.isError) {
    return <ErrorRegion error={connections.error} onRetry={() => connections.refetch()} />;
  }
  const items = connections.data.items;
  return (
    <>
      <StatFigure>{format.number(items.length)}</StatFigure>
      <p className="text-muted-foreground text-sm">{t(accessSummaryKey(items))}</p>
    </>
  );
}

const AGENTS_SECTION: SettingsSection = "agents";

export function AgentsCard() {
  const t = useTranslations("home");
  const settings = useOverlay(OVERLAY_PARAMS.settings);
  return (
    <SurfaceSection className="flex-[1_1_17.5rem] gap-3" title={t("connectedAgents")}>
      <AgentsSummary />
      <Button
        className="self-start bg-accent font-bold text-accent-foreground"
        onClick={() => settings.open(AGENTS_SECTION)}
        rounded="xl"
        type="button"
        variant="ghost"
      >
        {t("manageAgents")}
      </Button>
    </SurfaceSection>
  );
}
