"use client";

import { Tooltip } from "@anbase/components";
import { cn } from "@anbase/ui";
import type { AgentIdentity, AuditSource } from "@khizana/shared/host";
import { useTranslations } from "next-intl";

const CHIP =
  "inline-flex h-[18px] shrink-0 items-center whitespace-nowrap rounded-[5px] px-1.5 font-semibold text-[11px]";

const SOURCE_TONES = {
  web: "bg-muted text-muted-foreground",
  mcp: "bg-tint-indigo text-ink-indigo",
  telegram: "bg-tint-amber text-ink-amber",
  api: "bg-tint-slate text-ink-slate",
  job: "bg-tint-slate text-ink-slate",
  email: "bg-tint-slate text-ink-slate",
} as const satisfies Record<AuditSource, string>;

const OTHER_AGENT = "other" satisfies AgentIdentity["kind"];

/** The channel an action came through: MCP for agents, Web, Telegram and so on for people. */
export function SourceChip({ source }: { source: AuditSource }) {
  const t = useTranslations("activity");
  return <span className={cn(CHIP, SOURCE_TONES[source])}>{t(`sources.${source}`)}</span>;
}

export function FailedChip() {
  const t = useTranslations("activity");
  return <span className={cn(CHIP, "bg-destructive/10 text-destructive")}>{t("failed")}</span>;
}

/** A known agent by its product name; any other by the name it reported, which stays plain text. */
export function useAgentName(): (agent: AgentIdentity) => string {
  const t = useTranslations("activity");
  return (agent) => (agent.kind === OTHER_AGENT ? agent.name : t(`agentKinds.${agent.kind}`));
}

/** "Reported as <name> <version>": the client's own claim, shown, never trusted. */
export function useReportedAs(): (agent: AgentIdentity) => string {
  const t = useTranslations("activity");
  return (agent) => t("reportedAs", { name: agent.name, version: agent.version ?? "" }).trim();
}

/** The agent's name, truncated, with what the client reported about itself on hover. */
export function AgentName({ agent, className }: { agent: AgentIdentity; className?: string }) {
  const nameOf = useAgentName();
  const reportedAs = useReportedAs();
  return (
    <Tooltip content={reportedAs(agent)}>
      <span className={cn("min-w-0 truncate", className)}>{nameOf(agent)}</span>
    </Tooltip>
  );
}
