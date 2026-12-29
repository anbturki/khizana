import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import {
  type HostPermission,
  type HostPortsByPermission,
  type JsonValue,
  type MiniAppContext,
  type MiniAppRecordReader,
  type MiniAppRecords,
  type Operation,
  PermissionNotGrantedError,
} from "@khizana/host-sdk";
import { APP_RECORD_ERROR_CODES, APP_RECORD_LIMITS, APP_RECORD_SCOPE } from "@khizana/shared/host";
import { z } from "zod";
import {
  type Area,
  areaSchema,
  COLLECTIONS,
  ID_LENGTH,
  type Milestone,
  milestoneSchema,
  type Project,
  type ProjectKeyClaim,
  projectKeyClaimSchema,
  projectSchema,
  type Task,
  taskSchema,
  type View,
  viewSchema,
  WORK_PERMISSION,
} from "./model";

export type WorkContext = MiniAppContext<never, HostPermission>;
export type WorkOperation = Operation<never, HostPermission>;

const WORKSPACE = APP_RECORD_SCOPE.workspace;
const PAGE = 200;
/** Enough for a handful of writers racing on one record, such as a project's statuses. */
const WRITE_ATTEMPTS = 5;
const WRITE_BATCH = 10;

export interface Versioned<T> {
  readonly value: T;
  readonly version: number;
}

export interface Change<T> {
  readonly before: T;
  readonly after: T;
}

export function optionalPort<K extends HostPermission>(
  ctx: WorkContext,
  permission: K,
): HostPortsByPermission[K] | undefined {
  const ports: Partial<HostPortsByPermission> = ctx.ports;
  return ports[permission];
}

export function requiredPort<K extends HostPermission>(
  ctx: WorkContext,
  permission: K,
): HostPortsByPermission[K] {
  const port = optionalPort(ctx, permission);
  if (port === undefined) throw new PermissionNotGrantedError(permission);
  return port;
}

export function newId(): string {
  return crypto.randomUUID().replaceAll("-", "").slice(0, ID_LENGTH);
}

export function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

export function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function isVersionConflict(error: unknown): boolean {
  return error instanceof ConflictError && error.code === APP_RECORD_ERROR_CODES.versionConflict;
}

const jsonValue = z.json();

/** Drops absent optional fields, which JSON cannot hold. */
function toJson(value: unknown): JsonValue {
  return jsonValue.parse(JSON.parse(JSON.stringify(value)));
}

/** What an earlier version of the app stored may no longer parse; it is treated as absent. */
function readAs<T>(schema: z.ZodType<T>, data: unknown): T | null {
  const parsed = schema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

function writable<T>(schema: z.ZodType<T>, value: T): T {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
  throw new UnprocessableError(issues);
}

/** Reads one collection, remembering every record and its version for the rest of the request. */
function cachedCollection<T>(
  records: MiniAppRecordReader,
  collection: string,
  schema: z.ZodType<T>,
  idOf: (value: T) => string,
) {
  let cache = new Map<string, Versioned<T>>();
  let loaded: Promise<void> | null = null;

  function remember(value: T, version: number): void {
    cache.set(idOf(value), { value, version });
  }

  function forget(id: string): void {
    cache.delete(id);
  }

  async function fetch(id: string): Promise<Versioned<T> | null> {
    const record = await records.get(WORKSPACE, collection, id);
    const value = record === null ? null : readAs(schema, record.data);
    if (record === null || value === null) {
      forget(id);
      return null;
    }
    remember(value, record.version);
    return { value, version: record.version };
  }

  async function find(id: string): Promise<Versioned<T> | null> {
    return cache.get(id) ?? fetch(id);
  }

  async function loadAll(): Promise<void> {
    const listed = new Map<string, Versioned<T>>();
    let after: string | undefined;
    do {
      const page = await records.list(WORKSPACE, collection, { limit: PAGE, after });
      for (const record of page.records) {
        const value = readAs(schema, record.data);
        if (value !== null) listed.set(record.id, { value, version: record.version });
      }
      after = page.next ?? undefined;
    } while (after !== undefined);
    for (const [id, entry] of cache) {
      const fromList = listed.get(id);
      if (fromList === undefined || entry.version > fromList.version) listed.set(id, entry);
    }
    cache = listed;
  }

  async function all(): Promise<T[]> {
    loaded ??= loadAll();
    await loaded;
    return [...cache.values()].map((entry) => entry.value);
  }

  function versionOf(id: string): number {
    return cache.get(id)?.version ?? 0;
  }

  return { find, fetch, all, remember, forget, versionOf };
}

function collectionOf<T>(
  records: MiniAppRecords,
  collection: string,
  schema: z.ZodType<T>,
  idOf: (value: T) => string,
) {
  const reads = cachedCollection(records, collection, schema, idOf);

  async function require(id: string): Promise<Versioned<T>> {
    const found = await reads.find(id);
    if (found === null) throw new NotFoundError();
    return found;
  }

  /** Refuses a value its own schema rejects. `expectedVersion` 0 means the record must not exist yet. */
  async function put(value: T, expectedVersion: number): Promise<void> {
    const checked = writable(schema, value);
    const data = toJson(checked);
    const id = idOf(checked);
    const stored = await records.put({ scope: WORKSPACE, collection, id, data, expectedVersion });
    reads.remember(checked, stored.version);
  }

  async function create(value: T): Promise<void> {
    await put(value, 0);
  }

  /** Writes over the version last read; a conflicting writer makes it re-read and re-apply `change`. */
  async function update(id: string, change: (current: T) => T): Promise<Change<T>> {
    let current = await require(id);
    for (let attempt = 1; ; attempt += 1) {
      const next = change(current.value);
      if (sameValue(next, current.value)) return { before: current.value, after: current.value };
      try {
        await put(next, current.version);
        return { before: current.value, after: next };
      } catch (error) {
        if (!isVersionConflict(error) || attempt >= WRITE_ATTEMPTS) throw error;
        const fresh = await reads.fetch(id);
        if (fresh === null) throw new NotFoundError();
        current = fresh;
      }
    }
  }

  async function remove(id: string): Promise<boolean> {
    const removed = await records.delete(WORKSPACE, collection, id);
    reads.forget(id);
    return removed;
  }

  return {
    find: reads.find,
    all: reads.all,
    versionOf: reads.versionOf,
    require,
    put,
    create,
    update,
    remove,
  };
}

export function workStore(records: MiniAppRecords) {
  return {
    areas: collectionOf<Area>(records, COLLECTIONS.areas, areaSchema, (area) => area.id),
    projects: collectionOf<Project>(records, COLLECTIONS.projects, projectSchema, (p) => p.id),
    projectKeys: collectionOf<ProjectKeyClaim>(
      records,
      COLLECTIONS.projectKeys,
      projectKeyClaimSchema,
      (claim) => claim.key,
    ),
    milestones: collectionOf<Milestone>(
      records,
      COLLECTIONS.milestones,
      milestoneSchema,
      (milestone) => milestone.id,
    ),
    views: collectionOf<View>(records, COLLECTIONS.views, viewSchema, (view) => view.id),
    tasks: collectionOf<Task>(records, COLLECTIONS.tasks, taskSchema, (task) => task.key),
  };
}
export type WorkStore = ReturnType<typeof workStore>;

export function storeOf(ctx: WorkContext): WorkStore {
  return workStore(requiredPort(ctx, WORK_PERMISSION.records));
}

/** Every record the app holds, which the host caps per app. */
export async function recordCount(store: WorkStore): Promise<number> {
  const counts = await Promise.all([
    store.areas.all(),
    store.projects.all(),
    store.projectKeys.all(),
    store.milestones.all(),
    store.views.all(),
    store.tasks.all(),
  ]);
  return counts.reduce((total, values) => total + values.length, 0);
}

export async function requireRoomFor(store: WorkStore, count: number, path: string): Promise<void> {
  const left = APP_RECORD_LIMITS.maxPerApp - (await recordCount(store));
  if (count <= left) return;
  throw invalid(
    path,
    `Work holds at most ${APP_RECORD_LIMITS.maxPerApp} records; ${left} are left.`,
  );
}

/** Claims a project key with a record of its own, so two creates of one key cannot both win. */
export async function claimProjectKey(store: WorkStore, claim: ProjectKeyClaim): Promise<void> {
  const taken = new ConflictError(`Project key ${claim.key} is taken.`);
  const held = await store.projectKeys.find(claim.key);
  const holder = held === null ? null : await store.projects.find(held.value.projectId);
  if (holder !== null) throw taken;
  try {
    await store.projectKeys.put(claim, held?.version ?? 0);
  } catch (error) {
    throw isVersionConflict(error) ? taken : error;
  }
}

/** The read side a reference resolver gets: tasks, projects and milestones by id. */
export function resolverStore(records: MiniAppRecordReader) {
  return {
    projects: cachedCollection(records, COLLECTIONS.projects, projectSchema, (p) => p.id),
    milestones: cachedCollection(records, COLLECTIONS.milestones, milestoneSchema, (m) => m.id),
    tasks: cachedCollection(records, COLLECTIONS.tasks, taskSchema, (task) => task.key),
  };
}

/** Runs `write` over `items` a few at a time; settles each batch before raising its first failure. */
export async function inBatches<T>(
  items: readonly T[],
  write: (item: T) => Promise<void>,
): Promise<void> {
  for (let start = 0; start < items.length; start += WRITE_BATCH) {
    const results = await Promise.allSettled(items.slice(start, start + WRITE_BATCH).map(write));
    const failed = results.find((result) => result.status === "rejected");
    if (failed !== undefined) throw failed.reason;
  }
}
