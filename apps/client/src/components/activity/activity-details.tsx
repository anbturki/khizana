"use client";

import { CopyButton } from "@anbase/components";
import { cn } from "@anbase/ui";
import { PAGE_RESOURCE_KIND } from "@khizana/shared/host";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { ActivityItem } from "@/features/activity/api";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";

const MCP_ACTOR = "mcp_client" satisfies ActivityItem["actor"]["kind"];

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="mb-0.5 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide">
        {term}
      </dt>
      <dd className="m-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function TargetLink({ item }: { item: ActivityItem }) {
  const t = useTranslations("activity.details");
  const { workspace } = useWorkspace();
  if (item.target?.kind !== PAGE_RESOURCE_KIND) return null;
  return (
    <Link
      className={cn("rounded-sm text-primary-text underline-offset-2 hover:underline", FOCUS_RING)}
      href={pagePath(workspace.slug, item.target.id)}
    >
      {t("openPage")}
    </Link>
  );
}

/** Everything recorded about one event; an agent's name and version are its own unverified claim. */
export function ActivityDetails({ id, item }: { id: string; item: ActivityItem }) {
  const t = useTranslations("activity");
  const format = useFormatter();
  const { agent } = item;

  return (
    <dl
      className="mx-2.5 mt-0.5 mb-1.5 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-5 gap-y-2.5 rounded-xl bg-well px-3.5 py-3 text-[13px] md:ms-[82px]"
      id={id}
    >
      {agent === null ? null : (
        <Detail term={t("details.reportedAs")}>
          {agent.name} {agent.version}{" "}
          <span className="text-muted-foreground">{t("details.unverified")}</span>
        </Detail>
      )}
      {item.actor.kind === MCP_ACTOR ? (
        <Detail term={t("details.connection")}>{item.actor.label}</Detail>
      ) : null}
      <Detail term={t("details.channel")}>{t(`sources.${item.source}`)}</Detail>
      <Detail term={t("details.app")}>{item.app}</Detail>
      <Detail term={t("details.event")}>
        <span className="font-mono text-xs">{item.action}</span>
      </Detail>
      <Detail term={t("details.when")}>
        {format.dateTime(new Date(item.at), { dateStyle: "medium", timeStyle: "short" })}
      </Detail>
      <Detail term={t("details.target")}>
        <span className="flex flex-wrap items-center gap-2">
          <TargetLink item={item} />
          <CopyButton
            copiedLabel={t("details.copied")}
            label={t("details.copyId")}
            text={item.id}
          />
        </span>
      </Detail>
    </dl>
  );
}
