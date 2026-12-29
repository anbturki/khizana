import type { PgDatabase } from "drizzle-orm/pg-core";
import type { PostgresJsQueryResultHKT } from "drizzle-orm/postgres-js";

type CoreBuilder = PgDatabase<PostgresJsQueryResultHKT>;

// The core query builder only: host tables are not registered in the generated schema, so the
// relational `query` API cannot see them. `database.db` and its transactions both satisfy this.
export type HostDbExecutor = Pick<
  CoreBuilder,
  "select" | "selectDistinct" | "insert" | "update" | "delete" | "execute" | "$count"
>;

export interface HostDb extends HostDbExecutor {
  transaction<T>(work: (tx: HostDbExecutor) => Promise<T>): Promise<T>;
}
