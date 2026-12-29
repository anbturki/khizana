import { WORK_RESOURCE_KIND } from "@khizana/shared/work";
import { actorOf, indexTask, tombstone, unindexTask, withHistory } from "./effects";
import type { Task } from "./model";
import { inBatches, sameValue, type WorkContext, type WorkStore } from "./store";
import { loadSnapshot, lookupOf } from "./workspace";

function withoutPointers(task: Task, keys: ReadonlySet<string>): Task {
  const pointsAtRemoved = task.parent !== null && keys.has(task.parent);
  const links = task.links.filter((link) => !keys.has(link.key));
  if (!pointsAtRemoved && links.length === task.links.length) return task;
  return { ...task, parent: pointsAtRemoved ? null : task.parent, links };
}

/**
 * Removes tasks and every pointer at them: parents of their subtasks and links from other tasks.
 * Each key is added to `removed` as soon as its record is gone, so a caller can report a partial run.
 */
export async function removeTasks(
  ctx: WorkContext,
  store: WorkStore,
  all: readonly Task[],
  keys: ReadonlySet<string>,
  removed: string[],
): Promise<void> {
  await inBatches([...keys], async (key) => {
    if (await store.tasks.remove(key)) removed.push(key);
    await unindexTask(ctx, key);
    await tombstone(ctx, WORK_RESOURCE_KIND.task, key);
  });
  const pointing = all.filter(
    (task) => !keys.has(task.key) && withoutPointers(task, keys) !== task,
  );
  await inBatches(pointing, async (task) => {
    await store.tasks.update(task.key, (current) => withoutPointers(current, keys));
  });
}

export async function reindexTasks(
  ctx: WorkContext,
  store: WorkStore,
  tasks: readonly Task[],
): Promise<void> {
  if (tasks.length === 0) return;
  const lookup = lookupOf(await loadSnapshot(store));
  await inBatches(tasks, (task) => indexTask(ctx, lookup.facts(task), task.updatedAt));
}

/** Applies `change` to each task, records `field` in its history and re-indexes what changed. */
export async function rewriteTasks(
  ctx: WorkContext,
  store: WorkStore,
  keys: readonly string[],
  field: string,
  change: (task: Task) => Task,
  now: string,
): Promise<Task[]> {
  const actor = actorOf(ctx);
  const rewritten: Task[] = [];
  await inBatches(keys, async (key) => {
    const result = await store.tasks.update(key, (current) => {
      const next = change(current);
      if (next === current) return current;
      return withHistory({ ...next, updatedAt: now }, { at: now, by: actor, fields: [field] });
    });
    if (!sameValue(result.before, result.after)) rewritten.push(result.after);
  });
  await reindexTasks(ctx, store, rewritten);
  return rewritten;
}
