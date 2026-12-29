import { NotFoundError, UnprocessableError } from "@anbase/errors";
import {
  type AppRecord,
  type AppRecordScope,
  type HostPermission,
  type HostPortsByPermission,
  type MiniAppContext,
  type MiniAppRecords,
  type Operation,
  PermissionNotGrantedError,
} from "@khizana/host-sdk";
import type { z } from "zod";
import { ID_LENGTH } from "./model";

export type GymContext = MiniAppContext<never, HostPermission>;
export type GymOperation = Operation<never, HostPermission>;

export const MEMBER: AppRecordScope = "member";
export const WORKSPACE: AppRecordScope = "workspace";
const PAGE = 200;

export function optionalPort<K extends HostPermission>(
  ctx: GymContext,
  permission: K,
): HostPortsByPermission[K] | undefined {
  const ports: Partial<HostPortsByPermission> = ctx.ports;
  return ports[permission];
}

export function recordsOf(ctx: GymContext): MiniAppRecords {
  const port = optionalPort(ctx, "records.write");
  if (port === undefined) throw new PermissionNotGrantedError("records.write");
  return port;
}

export function newId(): string {
  return crypto.randomUUID().replaceAll("-", "").slice(0, ID_LENGTH);
}

/** What an earlier version of the app stored may no longer parse; it is treated as absent, not as a failure. */
export function readAs<T>(schema: z.ZodType<T>, data: unknown): T | null {
  const parsed = schema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function listAll<T>(
  records: MiniAppRecords,
  scope: AppRecordScope,
  collection: string,
  schema: z.ZodType<T>,
): Promise<T[]> {
  const all: T[] = [];
  let after: string | undefined;
  do {
    const page = await records.list(scope, collection, { limit: PAGE, after });
    all.push(...page.records.flatMap((record) => readAs(schema, record.data) ?? []));
    after = page.next ?? undefined;
  } while (after !== undefined);
  return all;
}

export async function listByPrefix(
  records: MiniAppRecords,
  scope: AppRecordScope,
  collection: string,
  prefix: string,
): Promise<AppRecord[]> {
  const found: AppRecord[] = [];
  let after: string | undefined = prefix;
  while (after !== undefined) {
    const page = await records.list(scope, collection, { limit: PAGE, after });
    const inRange = page.records.filter((record) => record.id.startsWith(prefix));
    found.push(...inRange);
    const leftRange = inRange.length < page.records.length;
    after = leftRange ? undefined : (page.next ?? undefined);
  }
  return found;
}

export async function findOne<T>(
  records: MiniAppRecords,
  scope: AppRecordScope,
  collection: string,
  id: string,
  schema: z.ZodType<T>,
): Promise<{ value: T; version: number } | null> {
  const record = await records.get(scope, collection, id);
  if (record === null) return null;
  const value = readAs(schema, record.data);
  return value === null ? null : { value, version: record.version };
}

export function validationError(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

export async function requireOne<T>(
  records: MiniAppRecords,
  scope: AppRecordScope,
  collection: string,
  id: string,
  schema: z.ZodType<T>,
): Promise<{ value: T; version: number }> {
  const found = await findOne(records, scope, collection, id, schema);
  if (found === null) throw new NotFoundError();
  return found;
}
