import type { AuditSummary, JsonValue, SearchLanguage, TargetState } from "@khizana/host-sdk";
import { WORK_LIMITS, WORK_RESOURCE_KIND } from "@khizana/shared/work";
import type { TaskFacts } from "./filter/engine";
import { type HistoryEntry, type Task, WORK_PERMISSION } from "./model";
import { optionalPort, type WorkContext } from "./store";

const SEARCH_LANGUAGE = "simple" satisfies SearchLanguage;
const DELETED = "deleted" satisfies TargetState;

export async function audit(
  ctx: WorkContext,
  verb: string,
  target: { readonly kind: string; readonly id: string },
  summary?: AuditSummary,
): Promise<void> {
  await ctx.audit.record({ verb, target, summary });
}

export async function publish(
  ctx: WorkContext,
  name: string,
  subject: { readonly kind: string; readonly id: string } | undefined,
  data: { readonly [key: string]: JsonValue },
): Promise<void> {
  await optionalPort(ctx, WORK_PERMISSION.events)?.publish({ name, subject, data });
}

export async function indexTask(ctx: WorkContext, facts: TaskFacts, updatedAt: string) {
  await optionalPort(ctx, WORK_PERMISSION.search)?.upsert({
    kind: WORK_RESOURCE_KIND.task,
    id: facts.key,
    title: facts.title,
    body: `${facts.key} ${facts.title}`,
    tags: [...facts.labels],
    language: SEARCH_LANGUAGE,
    updatedAt: new Date(updatedAt),
  });
}

export async function unindexTask(ctx: WorkContext, key: string): Promise<void> {
  await optionalPort(ctx, WORK_PERMISSION.search)?.remove({
    kind: WORK_RESOURCE_KIND.task,
    id: key,
  });
}

/** Links that point at a deleted resource show it as deleted instead of breaking. */
export async function tombstone(ctx: WorkContext, kind: string, id: string): Promise<void> {
  await optionalPort(ctx, WORK_PERMISSION.referencesWrite)?.tombstone({ kind, id }, DELETED);
}

export function withHistory(task: Task, entry: HistoryEntry): Task {
  const history = [...task.history, entry].slice(-WORK_LIMITS.historyPerTask);
  return { ...task, history };
}

export function actorOf(ctx: WorkContext): string {
  return ctx.actor.userId ?? ctx.actor.id;
}
