import { type HostDbExecutor, importRun } from "@khizana/db/host";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { ImportRun, ImportRunKey, ImportRunRepository } from "../application/transfer-store";

function match(key: ImportRunKey) {
  return and(
    eq(importRun.workspaceId, key.workspaceId),
    eq(importRun.app, key.app),
    eq(importRun.importer, key.importer),
    eq(importRun.contentSha256, key.contentSha256),
  );
}

export function createDrizzleImportRuns(exec: HostDbExecutor): ImportRunRepository {
  return {
    async find(key) {
      const [row] = await exec.select().from(importRun).where(match(key)).limit(1);
      if (row === undefined) return null;
      const { workspaceId, app, importer, contentSha256, itemCount, importedBy } = row;
      const run: ImportRun = {
        workspaceId,
        app,
        importer,
        contentSha256,
        itemCount,
        result: z.json().parse(row.result),
        importedBy,
      };
      return run;
    },

    async save(run) {
      const rows = await exec
        .insert(importRun)
        .values(run)
        .onConflictDoNothing()
        .returning({ app: importRun.app });
      return rows.length === 1;
    },
  };
}
