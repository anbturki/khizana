import { createRequestScopedPostgresDb, logPostgresNotice } from "@anbase/db";
import { createLogger } from "@anbase/logger";
import { config } from "@khizana/shared/config";
import * as schema from "./schemas";

// The placeholder URL lets static tools (drizzle-kit, schema generators)
// import the module without DATABASE_URL; a real query against it fails
// with ECONNREFUSED instead.
const PLACEHOLDER_URL = "postgres://placeholder:placeholder@localhost:5432/placeholder";

// A Worker request may have six connections opening at once, R2 calls
// included; skipping the type lookup saves a round trip while no column is an
// array type.
const WORKER_CONNECTION = { max: 5, fetch_types: false };

function databaseUrl(): string {
  return config.database.url ?? PLACEHOLDER_URL;
}

// Server NOTICEs can quote query input, so they reach the logger as their
// severity, code and message only, never stdout.
const logger = createLogger({ name: "db", level: config.log.level });
const onNotice = logPostgresNotice(logger, { level: "debug" });

// Outside a Worker request (the Bun entry, scripts) this is one lazy client.
export const database = createRequestScopedPostgresDb({
  fallback: () => ({ url: databaseUrl(), schema }),
  onNotice,
});

/** The part of a Hyperdrive binding a client needs. */
export interface ConnectionBinding {
  readonly connectionString: string;
}

/**
 * Runs `fn` on a client of its own: a Worker cannot reuse a connection
 * across requests. Without a binding it connects straight to DATABASE_URL.
 */
export function runWithDatabase<T>(fn: () => T, binding?: ConnectionBinding): T {
  const url = binding?.connectionString ?? databaseUrl();
  return database.runWithPostgresDb({ url, schema, options: WORKER_CONNECTION }, fn);
}
