import { NotFoundError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import type { WritableObjectStore } from "@anbase/storage";
import type { ReferenceCard, ResourceKindDefinition } from "@khizana/host-sdk";
import { formatRef, HOST_LIMITS, type HostLimits, type WorkspaceRole } from "@khizana/shared/host";
import { createMemoryAuditLog } from "../../audit/testing/memory-audit";
import { createMemoryRuns } from "../../jobs/testing/memory-runs";
import type { AppAccess, AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import { createMemoryObjectStore } from "../../shared/testing/memory-object-store";
import { createMemoryUnitOfWork } from "../../shared/testing/memory-unit-of-work";
import type { FileTxScope } from "../core/file-repository";
import { createFileUseCases } from "../core/use-cases";
import { createMemoryFileStore } from "./memory-files";

export const WS = "ws-a";
export const OTHER_WS = "ws-b";
export const APP = "fixture";
export const OTHER_APP = "other";
export const KIND = "probe";
export const WEB_ORIGIN = "https://khizana.test";
export const ACCEPT = ["image/*", "application/pdf"] as const;
export const USERS = { editor: "user-editor", other: "user-other", viewer: "user-viewer" } as const;

const logger = createLogger({ name: "files-test", level: "silent" });

const KIND_DEFINITION: ResourceKindDefinition = {
  kind: KIND,
  label: "Probe",
  renderModes: [],
  pathPatterns: [],
  searchable: false,
};

export function callAs(userId: string, workspaceId: string = WS): CallContext {
  return buildCallContext({ workspaceId, actor: userActor(userId) });
}

function accessOf(role: WorkspaceRole): AppAccess {
  const apps = new Set([APP, OTHER_APP]);
  return { role, accessible: apps, shown: apps };
}

/** Membership per user and workspace: anyone not listed is not a member. */
function membersOnly(): AppAccessPort {
  const members = new Map<string, AppAccess>([
    [`${USERS.editor} ${WS}`, accessOf("editor")],
    [`${USERS.other} ${WS}`, accessOf("editor")],
    [`${USERS.viewer} ${WS}`, accessOf("viewer")],
    [`${USERS.other} ${OTHER_WS}`, accessOf("editor")],
  ]);
  return {
    async forCaller(ctx) {
      const access = members.get(`${ctx.actor.userId} ${ctx.workspaceId}`);
      if (access === undefined) throw new NotFoundError();
      return access;
    },
  };
}

export interface FileFixtureOptions {
  readonly limits?: Partial<HostLimits>;
  readonly objectStore?: WritableObjectStore;
}

export function fileFixture(options: FileFixtureOptions = {}) {
  let now = new Date("2026-09-28T10:00:00.000Z");
  const clock = () => now;
  const store = createMemoryFileStore(clock);
  const objects = createMemoryObjectStore();
  const audit = createMemoryAuditLog();
  const runs = createMemoryRuns();
  /** Refs of records the resolver shows, as `formatRef` strings. */
  const visibleRecords = new Set<string>();

  const uow = createMemoryUnitOfWork<FileTxScope>((tx) => ({
    files: store.files,
    usage: store.usage,
    audit: audit.inTransaction(tx),
    runs: runs.inTransaction(tx),
  }));

  const useCases = createFileUseCases({
    appAccess: membersOnly(),
    policy: {
      acceptedTypes: async (_workspaceId, app) => (app === APP ? ACCEPT : null),
    },
    registry: {
      resourceKind: (app, kind) => (app === APP && kind === KIND ? KIND_DEFINITION : null),
    },
    guarded: {
      async cards(_ctx, refs) {
        const cards = new Map<string, ReferenceCard>();
        for (const ref of refs) {
          const uri = formatRef(ref);
          if (visibleRecords.has(uri)) cards.set(uri, { title: ref.id, href: "/x" });
        }
        return cards;
      },
    },
    files: store.files,
    usage: store.usage,
    uow,
    objectStore: options.objectStore ?? objects,
    dispatcher: runs.dispatcher,
    failureSink: audit.sink,
    clock,
    limits: { ...HOST_LIMITS, ...options.limits },
    logger,
    webOrigin: WEB_ORIGIN,
  });

  return {
    ...useCases,
    store,
    objects,
    audit,
    runs,
    showRecord: (id: string) => visibleRecords.add(formatRef({ app: APP, kind: KIND, id })),
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
    now: clock,
  };
}

export function pngBytes(size = 16): Uint8Array<ArrayBuffer> {
  return new Uint8Array(size).fill(7);
}

export async function streamBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
