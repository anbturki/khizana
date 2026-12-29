"use client";

import { useTranslations } from "next-intl";
import { actionMessageKey } from "@/features/activity/activity-actions";
import { USER_ACTOR } from "@/features/activity/activity-filters";
import type { ActivityItem } from "@/features/activity/api";
import { type TargetName, useTargetNames } from "@/features/activity/use-target-names";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { useAgentName } from "./attribution";

export interface RowWords {
  /** Who acted: the agent's name, "You", or the name the api recorded. */
  readonly actorOf: (item: ActivityItem) => string;
  /** The plain-words verb, or null when the code is unknown and shows as itself. */
  readonly verbOf: (item: ActivityItem) => string | null;
  readonly targetOf: (item: ActivityItem) => TargetName | null;
  /** Everything a row reads as, for the search field. */
  readonly textOf: (item: ActivityItem) => string;
}

export function useRowWords(): RowWords {
  const t = useTranslations("activity");
  const { workspace, user } = useWorkspace();
  const agentName = useAgentName();
  const targetOf = useTargetNames(workspace.id);

  function actorOf(item: ActivityItem): string {
    if (item.agent !== null) return agentName(item.agent);
    if (item.actor.kind === USER_ACTOR && item.actor.id === user.id) return t("you");
    return item.actor.label;
  }

  function verbOf(item: ActivityItem): string | null {
    const key = actionMessageKey(item.action);
    if (key === null) return null;
    return t(`actions.${key}`, { app: item.app, tool: item.target?.id ?? "" });
  }

  function textOf(item: ActivityItem): string {
    const target = targetOf(item);
    return [actorOf(item), verbOf(item) ?? item.action, target?.title, target?.spaceName, item.app]
      .filter((part) => part !== undefined && part !== null)
      .join(" ");
  }

  return { actorOf, verbOf, targetOf, textOf };
}
