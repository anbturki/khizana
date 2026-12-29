import { ConflictError, ForbiddenError, NotFoundError, UnprocessableError } from "@anbase/errors";
import {
  type AppRecord,
  type AppRecordScope,
  type AuditSource,
  type HostPermission,
  type HostPortsByPermission,
  type MiniAppContext,
  type MiniAppInfrastructure,
  type MiniAppMailDomains,
  type MiniAppRecords,
  type Operation,
  PermissionNotGrantedError,
  ROLE_RANK,
} from "@khizana/host-sdk";
import type { z } from "zod";
import { ID_LENGTH, type MailboxSettings, mailboxSettingsSchema } from "./model";

export type MailboxContext = MiniAppContext<never, HostPermission>;
export type MailboxOperation = Operation<never, HostPermission>;
export type MailboxLogger = MiniAppInfrastructure["logger"];

export const AFTER_EFFECTS = {
  publish: "publish",
  audit: "audit",
  notify: "notify",
  keepCopy: "keep_copy",
  receipt: "receipt",
} as const;
export type AfterEffect = (typeof AFTER_EFFECTS)[keyof typeof AFTER_EFFECTS];

export const WORKSPACE: AppRecordScope = "workspace";
export const PAGE_SIZE = 200;
const WRITE_ATTEMPTS = 4;
const MEMBER_VIEW_SOURCE = "web" satisfies AuditSource;
const OWNER_ONLY = "Only a workspace owner can do this.";
const BUSY = "That changed at the same moment. Try again.";
const encoder = new TextEncoder();

/**
 * For work after mail already went out or was already stored: a thrown error there would make the
 * caller retry and send or store it twice, so a failure is logged and reported as false.
 */
export async function bestEffort(
  logger: MailboxLogger,
  step: AfterEffect,
  work: () => Promise<unknown>,
): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (error) {
    logger.warn({ step, err: error }, "mailbox after-effect failed");
    return false;
  }
}

export function optionalPort<K extends HostPermission>(
  ctx: MailboxContext,
  permission: K,
): HostPortsByPermission[K] | undefined {
  const ports: Partial<HostPortsByPermission> = ctx.ports;
  return ports[permission];
}

export function requiredPort<K extends HostPermission>(
  ctx: MailboxContext,
  permission: K,
): HostPortsByPermission[K] {
  const port = optionalPort(ctx, permission);
  if (port === undefined) throw new PermissionNotGrantedError(permission);
  return port;
}

export function recordsOf(ctx: MailboxContext): MiniAppRecords {
  return requiredPort(ctx, "records.write");
}

export function mailDomainsOf(ctx: MailboxContext): MiniAppMailDomains {
  return requiredPort(ctx, "email.receive");
}

export function settingsOf(ctx: MailboxContext): MailboxSettings {
  return mailboxSettingsSchema.parse(ctx.settings);
}

export function newId(): string {
  return crypto.randomUUID().replaceAll("-", "").slice(0, ID_LENGTH);
}

/** A record id is limited to 128 name characters, so a long or free-form key is stored as its digest. */
export async function digestId(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The web UI shows every member all mail; any other caller sees only its own connection's. */
export function seesEveryAddress(ctx: MailboxContext): boolean {
  return ctx.source === MEMBER_VIEW_SOURCE;
}

export function ownerOnly(ctx: MailboxContext): void {
  if (ROLE_RANK[ctx.role] < ROLE_RANK.owner) throw new ForbiddenError(OWNER_ONLY);
}

export function validationError(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

export function readAs<T>(schema: z.ZodType<T>, data: unknown): T | null {
  const parsed = schema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function listAll<T>(
  records: MiniAppRecords,
  collection: string,
  schema: z.ZodType<T>,
): Promise<T[]> {
  const all: T[] = [];
  let after: string | undefined;
  do {
    const page = await records.list(WORKSPACE, collection, { limit: PAGE_SIZE, after });
    all.push(...page.records.flatMap((record) => readAs(schema, record.data) ?? []));
    after = page.next ?? undefined;
  } while (after !== undefined);
  return all;
}

/** Visits the records whose id starts with the prefix, in id order, until the visitor answers false. */
export async function scanPrefix(
  records: MiniAppRecords,
  collection: string,
  prefix: string,
  visit: (record: AppRecord) => boolean,
): Promise<void> {
  let after: string | undefined = prefix;
  while (after !== undefined) {
    const page = await records.list(WORKSPACE, collection, { limit: PAGE_SIZE, after });
    for (const record of page.records) {
      if (!record.id.startsWith(prefix) || !visit(record)) return;
    }
    after = page.next ?? undefined;
  }
}

export async function requireOne<T>(
  records: MiniAppRecords,
  collection: string,
  id: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const record = await records.get(WORKSPACE, collection, id);
  const value = record === null ? null : readAs(schema, record.data);
  if (value === null) throw new NotFoundError();
  return value;
}

export async function putRecord(
  records: MiniAppRecords,
  collection: string,
  id: string,
  data: AppRecord["data"],
): Promise<void> {
  await records.put({ scope: WORKSPACE, collection, id, data });
}

/** Writes a record that must not exist yet; a ConflictError means another write got there first. */
export async function createRecord(
  records: MiniAppRecords,
  collection: string,
  id: string,
  data: AppRecord["data"],
): Promise<void> {
  await records.put({ scope: WORKSPACE, collection, id, data, expectedVersion: 0 });
}

/** Reads a record, lets `change` decide the new data (null deletes it) and writes it only if nobody else did meanwhile. */
export async function updateRecord<T>(
  records: MiniAppRecords,
  target: { collection: string; id: string; schema: z.ZodType<T> },
  change: (current: T | null, stored: AppRecord | null) => AppRecord["data"] | null,
): Promise<void> {
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
    const record = await records.get(WORKSPACE, target.collection, target.id);
    const current = record === null ? null : readAs(target.schema, record.data);
    const next = change(current, record);
    try {
      if (next === null) {
        if (record !== null) {
          await records.delete(WORKSPACE, target.collection, target.id, {
            expectedVersion: record.version,
          });
        }
        return;
      }
      const expectedVersion = record?.version ?? 0;
      await records.put({
        scope: WORKSPACE,
        collection: target.collection,
        id: target.id,
        data: next,
        expectedVersion,
      });
      return;
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
    }
  }
  throw new ConflictError(BUSY);
}
