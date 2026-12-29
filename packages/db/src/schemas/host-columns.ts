import { type AnyColumn, type SQL, sql } from "drizzle-orm";
import { text, timestamp } from "drizzle-orm/pg-core";
import { organization } from "./auth";

const MILLISECOND_PRECISION = 3;

export const workspaceIdColumn = () => text("workspace_id").notNull();

export const workspaceFkColumn = () =>
  workspaceIdColumn().references(() => organization.id, { onDelete: "cascade" });

export const instantColumn = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date", precision: MILLISECOND_PRECISION });

// Check constraints are serialized to DDL as text, so the values are inlined literals, not parameters.
function literalList(values: readonly string[]): SQL {
  const literals = values.map((value) => `'${value.replaceAll("'", "''")}'`);
  return sql.raw(literals.join(", "));
}

export function inList(column: AnyColumn, values: readonly string[]): SQL {
  return sql`${column} in (${literalList(values)})`;
}

export function allInList(column: AnyColumn, values: readonly string[]): SQL {
  return sql`${column} <@ array[${literalList(values)}]::text[]`;
}

export function allOrNone(...columns: AnyColumn[]): SQL {
  const count = sql.raw(String(columns.length));
  return sql`num_nulls(${sql.join(columns, sql`, `)}) in (0, ${count})`;
}

export function atMostChars(column: AnyColumn, max: number): SQL {
  return sql`char_length(${column}) <= ${sql.raw(String(max))}`;
}
