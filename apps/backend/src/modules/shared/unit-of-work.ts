import type { HostDb, HostDbExecutor } from "@khizana/db/host";

export interface UnitOfWork<S> {
  run<T>(work: (scope: S) => Promise<T>): Promise<T>;
}

export function createDrizzleUnitOfWork<S>(
  db: HostDb,
  buildScope: (exec: HostDbExecutor) => S,
): UnitOfWork<S> {
  return {
    run: (work) => db.transaction((tx) => work(buildScope(tx))),
  };
}
