import { runInWorkerScope, type WorkerExecutionContext } from "@anbase/elysia";
import { runWithDatabase } from "@khizana/db";
import { runWithBackupBucket } from "../lib/backup-storage";
import type { WorkerBindings } from "../lib/bindings";
import { runWithBucket } from "../lib/storage";

/**
 * What the generated `around` gives a fetch, for an entrypoint that is not one: the Worker scope,
 * the request's own database client and the R2 bucket. Nested in the same order as `around`.
 */
export function inBindingScope<T>(
  env: WorkerBindings,
  ctx: WorkerExecutionContext,
  fn: () => Promise<T>,
): Promise<T> {
  return runInWorkerScope({ env, ctx }, () =>
    runWithDatabase(
      () => runWithBucket(() => runWithBackupBucket(fn, env.BACKUPS), env.FILES),
      env.HYPERDRIVE,
    ),
  );
}
