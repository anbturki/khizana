import {
  type AuditEventInput,
  type AuditPort,
  createAuditPort,
  type DrizzlePostgresAuditExecutor,
} from "@anbase/audit";
import { createKeysetCursorCodec } from "@anbase/db";
import { loadEnv } from "@anbase/env";
import { auditEvents, database } from "@khizana/db";
import type { ActorKind, AuditSource } from "@khizana/shared/host";
import { z } from "zod";

const env = loadEnv(
  z.object({
    // 32 random bytes, base64: openssl rand -base64 32
    AUDIT_CURSOR_KEY: z.string().min(1),
  }),
);

/** An event this project records, limited to its own surfaces and actor kinds. */
export type AppAuditEvent = AuditEventInput & {
  surface: AuditSource;
  actor: { kind: ActorKind; id: string };
};

const cursorCodec = createKeysetCursorCodec(env.AUDIT_CURSOR_KEY);

/** The audit log on the current database client (on a Worker, the request's own). */
export function auditLog(): AuditPort<DrizzlePostgresAuditExecutor> {
  return createAuditPort({
    adapter: "drizzle-postgres",
    options: {
      db: database.db,
      table: auditEvents,
      cursorCodec,
      maxPageSize: 100,
    },
    metadataMaxBytes: 16384,
    redactKeys: [],
  });
}

type Transaction = Parameters<Parameters<typeof database.db.transaction>[0]>[0];

export type RecordAuditEvent = (event: AppAuditEvent) => Promise<void>;

/**
 * Runs `work` in one transaction; every event it records commits or rolls
 * back with the writes it describes.
 */
export function auditedTransaction<T>(
  work: (tx: Transaction, record: RecordAuditEvent) => Promise<T>,
): Promise<T> {
  return database.db.transaction((tx) =>
    work(tx, (event) => auditLog().append(event, { executor: tx })),
  );
}
