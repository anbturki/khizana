import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import {
  type AppResolveContext,
  createGrantView,
  formatRef,
  HOST_SDK_VERSION,
  type HostPermission,
  type MentionEntry,
  type MiniApp,
  type MiniAppAuditInput,
  type MiniAppContext,
  type MiniAppPorts,
  type MiniAppReferenceWriter,
  type MiniAppSearchWriter,
  type OwnRef,
  PermissionNotGrantedError,
  type SearchDocumentInput,
  toCallable,
  validateCatalog,
  validateMiniApp,
} from "@khizana/host-sdk";
import { createFixtureMiniApp, FIXTURE_AUDIT_VERBS, fixtureMiniApp, PROBE_KIND } from "./index";

const NOW = new Date("2026-09-24T00:00:00.000Z");
const logger = createLogger({ name: "fixture-test", level: "silent" });

function build(factory = fixtureMiniApp): MiniApp {
  return factory({ logger, clock: () => NOW });
}

const app = build();
const resolveContext: AppResolveContext = {
  workspaceId: "ws-1",
  actor: { kind: "user", id: "user-1", userId: "user-1", label: "Probe user" },
  role: "editor",
  requestId: "req-1",
  records: { get: async () => null, list: async () => ({ records: [], next: null }) },
};

interface Recorded {
  readonly upserts: SearchDocumentInput[];
  readonly removed: OwnRef[];
  readonly synced: Array<{ from: OwnRef; entries: readonly MentionEntry[] }>;
  readonly audited: MiniAppAuditInput[];
}

function recordingPorts(granted: readonly HostPermission[], recorded: Recorded) {
  const search: MiniAppSearchWriter = {
    upsert: async (doc) => {
      recorded.upserts.push(doc);
    },
    remove: async (ref) => {
      recorded.removed.push(ref);
    },
    query: async () => [],
  };
  const references: MiniAppReferenceWriter = {
    syncMentions: async (from, entries) => {
      recorded.synced.push({ from, entries });
      return { added: entries.map((entry) => entry.to), removed: [] };
    },
    link: async () => {
      throw new Error("not used by the fixture");
    },
    unlink: async () => {},
    tombstone: async () => 1,
  };
  const ports: MiniAppPorts<never, HostPermission> = {};
  if (granted.includes("search.write")) ports["search.write"] = search;
  if (granted.includes("references.write")) ports["references.write"] = references;
  return ports;
}

function context(granted: readonly HostPermission[]) {
  const recorded: Recorded = { upserts: [], removed: [], synced: [], audited: [] };
  const ctx: MiniAppContext<never, HostPermission> = {
    workspaceId: "ws-1",
    app: app.manifest.id,
    actor: resolveContext.actor,
    role: "editor",
    requestId: "req-1",
    source: "web",
    settings: { greeting: "hello" },
    permissions: createGrantView(granted),
    ports: recordingPorts(granted, recorded),
    audit: {
      record: async (input) => {
        recorded.audited.push(input);
      },
    },
    members: { isMember: async (userId) => userId === resolveContext.actor.id },
  };
  return { ctx, recorded };
}

function operation(id: string) {
  const found = app.operations.find((candidate) => candidate.spec.id === id);
  if (found === undefined) throw new Error(`fixture has no operation ${id}`);
  return found;
}

async function run(id: string, input: unknown, granted: readonly HostPermission[]) {
  const { ctx, recorded } = context(granted);
  const op = toCallable(operation(id));
  const output = await op.handle(ctx, op.spec.input.parse(input));
  return { output: op.spec.output.parse(output), recorded };
}

describe("fixture manifest", () => {
  test("passes host validation", () => {
    expect(validateMiniApp(app, HOST_SDK_VERSION)).toEqual([]);
  });

  test("two instances with different ids form a valid catalog", () => {
    const second = build(createFixtureMiniApp({ id: "fixture-b", pingCommand: "pingb" }));
    expect(second.manifest.mcp.toolsPrefix).toBe("fixtureb");
    expect(validateCatalog([app, second], HOST_SDK_VERSION)).toEqual([]);
  });

  test("options change the permissions and version", () => {
    const upgraded = build(
      createFixtureMiniApp({
        version: "1.1.0",
        required: ["references.read", "search.write"],
        optional: [],
      }),
    );
    expect(upgraded.manifest.version).toBe("1.1.0");
    expect(upgraded.manifest.permissions).toEqual({
      required: ["references.read", "search.write"],
      optional: [],
    });
  });
});

describe("probe resolver", () => {
  const ref = (id: string, appId = "fixture") => ({ app: appId, kind: PROBE_KIND, id });

  test("grants, forbids or does not find by id prefix", async () => {
    const results = await app.resolver?.resolve(resolveContext, [
      ref("granted-1"),
      ref("forbidden-1"),
      ref("other-1"),
      ref("granted-1", "another-app"),
    ]);
    expect(results?.map((result) => result.access)).toEqual([
      "granted",
      "forbidden",
      "not_found",
      "not_found",
    ]);
    expect(results?.[0]).toMatchObject({
      card: { title: "Probe granted-1", href: "/apps/fixture/probes/granted-1" },
    });
  });

  test("matches its own card links only", async () => {
    expect(await app.resolver?.match?.(resolveContext, "/apps/fixture/probes/granted%201")).toEqual(
      ref("granted 1"),
    );
    expect(
      await app.resolver?.match?.(resolveContext, "/apps/fixture-b/probes/granted-1"),
    ).toBeNull();
  });

  test("embeds one paragraph for a granted probe and nothing otherwise", async () => {
    const granted = await app.embedder?.embed(resolveContext, ref("granted-1"), 10);
    expect(granted).toMatchObject({
      access: "granted",
      blocks: [{ type: "paragraph" }],
      truncated: false,
    });
    const forbidden = await app.embedder?.embed(resolveContext, ref("forbidden-1"), 10);
    expect(forbidden).toEqual({ access: "forbidden" });
  });
});

describe("fixture operations", () => {
  test("ping_host answers with the configured greeting", async () => {
    const { output } = await run("ping_host", {}, []);
    expect(output).toEqual({ pong: true, greeting: "hello" });
    expect(operation("ping_host").formatTelegram?.(output)).toBe("pong, hello");
  });

  test("index_probe degrades without search.write", async () => {
    const { output, recorded } = await run("index_probe", { probeId: "granted-1" }, [
      "references.read",
    ]);
    expect(output).toEqual({ indexed: false, probeId: "granted-1" });
    expect(recorded.upserts).toEqual([]);
    expect(recorded.audited).toEqual([]);
  });

  test("index_probe writes to search and audits when search.write is granted", async () => {
    const { output, recorded } = await run("index_probe", { probeId: "granted-1" }, [
      "search.write",
    ]);
    expect(output).toEqual({ indexed: true, probeId: "granted-1" });
    expect(recorded.upserts).toMatchObject([{ kind: PROBE_KIND, id: "granted-1", updatedAt: NOW }]);
    expect(recorded.audited).toEqual([
      { verb: FIXTURE_AUDIT_VERBS.indexed, target: { kind: PROBE_KIND, id: "granted-1" } },
    ]);
    expect(operation("index_probe").refsOf?.(output)).toEqual([
      { app: "fixture", kind: PROBE_KIND, id: "granted-1" },
    ]);
  });

  test("mention_probes needs references.write", async () => {
    const attempt = run("mention_probes", { probeId: "granted-1", targets: [] }, [
      "references.read",
    ]);
    await expect(attempt).rejects.toBeInstanceOf(PermissionNotGrantedError);
  });

  test("mention_probes syncs the parsed references", async () => {
    const target = { app: "fixture-b", kind: PROBE_KIND, id: "granted-2" };
    const { output, recorded } = await run(
      "mention_probes",
      { probeId: "granted-1", targets: [formatRef(target)] },
      ["references.write"],
    );
    expect(output).toEqual({ added: 1, removed: 0 });
    expect(recorded.synced).toEqual([
      { from: { kind: PROBE_KIND, id: "granted-1" }, entries: [{ to: target, kind: "mentions" }] },
    ]);
  });

  test("mention_probes rejects a target that is not a reference", () => {
    expect(() =>
      operation("mention_probes").spec.input.parse({ probeId: "p", targets: ["nope"] }),
    ).toThrow();
  });

  test("forget_probe requires confirm and uses whatever ports are granted", async () => {
    expect(() => operation("forget_probe").spec.input.parse({ probeId: "granted-1" })).toThrow();
    const { output, recorded } = await run(
      "forget_probe",
      { probeId: "granted-1", confirm: true },
      ["references.write", "search.write"],
    );
    expect(output).toEqual({ tombstoned: 1, unindexed: true });
    expect(recorded.removed).toEqual([{ kind: PROBE_KIND, id: "granted-1" }]);
    expect(recorded.audited).toHaveLength(1);
  });
});
