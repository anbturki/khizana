import { describe, expect, test } from "bun:test";
import { type HostPermission, MINI_APP_ACCENTS, WIDGET_LIMITS } from "@khizana/shared/host";
import { z } from "zod";
import { bindJob, type EventSubscriber, type Job } from "../job";
import type { MailReceiver } from "../mail";
import type {
  AppLinkKindDefinition,
  ManifestWidget,
  MiniAppManifest,
  ReferenceManifest,
  ResourceKindDefinition,
} from "../manifest";
import type { MiniApp } from "../mini-app";
import {
  bindOperation,
  defineOperationSpec,
  type Operation,
  type OperationSpec,
} from "../operation";
import type { ReferenceEmbedder, ReferenceResolver } from "../references";
import { validateCatalog, validateMiniApp } from "./validate";

const HOST_VERSION = "0.1.0";
type AnyOperation = Operation<HostPermission, HostPermission>;
type AnyJob = Job<HostPermission, HostPermission>;
type AnySubscriber = EventSubscriber<HostPermission, HostPermission>;
const SUBSCRIBED_EVENT = "other.thing_changed";
const HOURLY = "0 * * * *";

const resolver: ReferenceResolver = {
  resolve: async () => [],
  match: async () => null,
};
const embedder: ReferenceEmbedder = { embed: async () => ({ access: "not_found" }) };

const itemKind: ResourceKindDefinition = {
  kind: "item",
  label: "Item",
  renderModes: ["link", "embed"],
  pathPatterns: ["^/apps/sample/items/([^/]+)$"],
  searchable: true,
};

const followsKind: AppLinkKindDefinition = {
  name: "sample.follows",
  label: "Follows",
  inverseLabel: "Followed by",
  symmetric: false,
  acyclic: true,
  maxOutgoing: null,
  from: ["sample/item"],
  to: ["sample/*", "other/thing"],
};

const references: ReferenceManifest = {
  contractVersion: 1,
  resourceKinds: [itemKind],
  linkKinds: [followsKind],
  capabilities: ["match", "embed"],
  iconKeys: ["item"],
};

const manifest: MiniAppManifest<HostPermission, HostPermission> = {
  id: "sample",
  name: "Sample",
  shortName: "Sample",
  description: "Validation baseline.",
  icon: "item",
  version: "1.0.0",
  minHostVersion: "0.1.0",
  permissions: { required: ["references.read"], optional: ["search.write"] },
  sensitivity: "normal",
  settingsSchema: z.object({}),
  events: { publishes: ["sample.item_changed"], subscribes: [] },
  ui: { navLabel: "Sample" },
  mcp: { toolsPrefix: "sample" },
  references,
};

function spec(overrides: Partial<OperationSpec>): OperationSpec {
  return defineOperationSpec({
    id: "list_items",
    title: "List items",
    description: "Lists items.",
    access: "read",
    destructive: false,
    input: z.object({}),
    output: z.object({}),
    http: { method: "GET", path: "/items" },
    ...overrides,
  });
}

function operation(overrides: Partial<OperationSpec> = {}): AnyOperation {
  return bindOperation(spec(overrides), {
    handle: async () => ({}),
    parseTelegram: () => ({}),
    formatTelegram: () => "ok",
  });
}

function operationWithoutTelegramAdapters(overrides: Partial<OperationSpec>): AnyOperation {
  return bindOperation(spec(overrides), { handle: async () => ({}) });
}

// Stands in for a manifest that arrives without type checking, such as a future third-party app.
function withUncheckedField<T extends object>(value: T, field: string, raw: unknown): T {
  const copy = structuredClone(value);
  Reflect.set(copy, field, raw);
  return copy;
}

function job(id: string): AnyJob {
  return bindJob({ id, description: "Sends a digest.", input: z.object({}) }, async () => {});
}

function subscriber(event: string): AnySubscriber {
  return { event, handle: async () => {} };
}

const mailReceiver: MailReceiver<HostPermission, HostPermission> = {
  handle: async () => ({ outcome: "stored" }),
};

function sampleApp(overrides: Partial<MiniApp> = {}): MiniApp {
  return { manifest, operations: [operation()], resolver, embedder, ...overrides };
}

function withManifest(changes: Partial<MiniAppManifest<HostPermission, HostPermission>>): MiniApp {
  return sampleApp({ manifest: { ...manifest, ...changes } });
}

function withUncheckedAccent(raw: unknown): MiniApp {
  const app = withManifest({});
  Reflect.set(app.manifest, "accent", raw);
  return app;
}

function withReferences(changes: Partial<ReferenceManifest>): MiniApp {
  return withManifest({ references: { ...references, ...changes } });
}

function declaringPortPermission(
  permission: HostPermission,
  changes: Partial<MiniAppManifest<HostPermission, HostPermission>> = {},
): MiniApp {
  const optional = [...manifest.permissions.optional, permission];
  return withManifest({ ...changes, permissions: { ...manifest.permissions, optional } });
}

function recurringJob(id: string, cron: string, input: z.ZodType = z.object({})): AnyJob {
  const recurring = { cron, target: "installation" } as const;
  return bindJob({ id, description: "Sends a digest.", input, recurring }, async () => {});
}

const onlyHourly = { validCron: (cron: string) => cron === HOURLY };

function paths(app: MiniApp): readonly string[] {
  return validateMiniApp(app, HOST_VERSION, onlyHourly).map((issue) => issue.path);
}

describe("validateMiniApp", () => {
  test("accepts the baseline app", () => {
    expect(validateMiniApp(sampleApp(), HOST_VERSION)).toEqual([]);
  });

  test("every host accent is accepted", () => {
    for (const accent of MINI_APP_ACCENTS) {
      expect(validateMiniApp(withManifest({ accent }), HOST_VERSION)).toEqual([]);
    }
  });

  test("an accent outside the host set names the field, not the value", () => {
    const issues = validateMiniApp(withUncheckedAccent("#ff00ff"), HOST_VERSION);
    expect(issues.map((issue) => issue.path)).toEqual(["sample.accent"]);
    expect(issues[0]?.message).not.toContain("#ff00ff");
  });

  describe("reminders", () => {
    const daily = { key: "daily_session", label: "Daily session", defaultTimeOfDay: "09:00" };
    const withPermission = { required: [], optional: ["reminders.write"] } as const;
    const rejected = (reminders: MiniAppManifest<HostPermission, HostPermission>["reminders"]) =>
      validateMiniApp(withManifest({ reminders, permissions: withPermission }), HOST_VERSION).map(
        (issue) => issue.path,
      );

    test("a well-formed declaration is accepted and none is fine", () => {
      expect(rejected([daily])).toEqual([]);
      expect(rejected(undefined)).toEqual([]);
    });

    test("bad key, label, time and duplicates are named at the field", () => {
      expect(rejected([{ ...daily, key: "Daily-Session" }])).toEqual(["sample.reminders"]);
      expect(rejected([{ ...daily, label: "  " }])).toEqual(["sample.reminders"]);
      expect(rejected([{ ...daily, defaultTimeOfDay: "9:00" }])).toEqual(["sample.reminders"]);
      expect(rejected([daily, daily])).toEqual(["sample.reminders"]);
    });

    test("declaring reminders without the permission is refused", () => {
      const issues = validateMiniApp(withManifest({ reminders: [daily] }), HOST_VERSION);
      expect(issues.map((issue) => issue.path)).toEqual(["sample.reminders"]);
    });

    test("more than the per-app limit is refused", () => {
      const many = Array.from({ length: 11 }, (_, i) => ({ ...daily, key: `r${i}` }));
      expect(rejected(many)).toEqual(["sample.reminders"]);
    });
  });

  describe("rubrics", () => {
    const criterion = { id: "acknowledge", description: "Acknowledges the client's point first." };
    const rubric = {
      id: "reply_structure",
      instructions: "Judge whether each segment does its job.",
      criteria: [criterion],
    };
    const withPermission = { required: [], optional: ["ai.judge"] } as const;
    const rejected = (rubrics: MiniAppManifest<HostPermission, HostPermission>["rubrics"]) =>
      validateMiniApp(withManifest({ rubrics, permissions: withPermission }), HOST_VERSION).map(
        (issue) => issue.path,
      );

    test("a well-formed rubric is accepted and none is fine", () => {
      expect(rejected([rubric])).toEqual([]);
      expect(rejected(undefined)).toEqual([]);
    });

    test("bad ids, instructions, criteria and duplicates are named at the field", () => {
      expect(rejected([{ ...rubric, id: "Reply-Structure" }])).toEqual(["sample.rubrics"]);
      expect(rejected([{ ...rubric, instructions: " " }])).toEqual(["sample.rubrics"]);
      expect(rejected([{ ...rubric, criteria: [] }])).toEqual(["sample.rubrics"]);
      expect(rejected([{ ...rubric, criteria: [criterion, criterion] }]).length).toBe(1);
      expect(rejected([rubric, rubric])).toEqual(["sample.rubrics"]);
    });

    test("declaring rubrics without the permission is refused", () => {
      const issues = validateMiniApp(withManifest({ rubrics: [rubric] }), HOST_VERSION);
      expect(issues.map((issue) => issue.path)).toEqual(["sample.rubrics"]);
    });
  });

  describe("data transfer", () => {
    const importOp = operationWithoutTelegramAdapters({
      id: "import_items",
      access: "write",
      http: { method: "POST", path: "/items/import" },
    });
    const exportOp = operation({
      id: "export_items",
      http: { method: "GET", path: "/items/export" },
    });
    const transfer = {
      imports: [{ id: "items", label: "Items", operation: "import_items" }],
      exports: [{ id: "items", label: "Items", operation: "export_items" }],
    };
    const app = (dataTransfer: MiniAppManifest<HostPermission, HostPermission>["dataTransfer"]) =>
      sampleApp({
        manifest: { ...manifest, dataTransfer },
        operations: [operation(), importOp, exportOp],
      });
    const paths = (candidate: MiniApp) =>
      validateMiniApp(candidate, HOST_VERSION).map((issue) => issue.path);

    test("operations of the right access are accepted, and none is fine", () => {
      expect(paths(app(transfer))).toEqual([]);
      expect(paths(app(undefined))).toEqual([]);
    });

    test("an unknown operation, a wrong access level and a duplicate id are named at the field", () => {
      const missing = {
        ...transfer,
        imports: [{ id: "items", label: "Items", operation: "nope" }],
      };
      expect(paths(app(missing))).toEqual(["sample.dataTransfer.imports"]);
      const wrongImport = {
        ...transfer,
        imports: [{ id: "items", label: "Items", operation: "export_items" }],
      };
      expect(paths(app(wrongImport))).toEqual(["sample.dataTransfer.imports"]);
      const wrongExport = {
        ...transfer,
        exports: [{ id: "items", label: "Items", operation: "import_items" }],
      };
      expect(paths(app(wrongExport))).toEqual(["sample.dataTransfer.exports"]);
      const twice = { ...transfer, exports: [...transfer.exports, ...transfer.exports] };
      expect(paths(app(twice))).toEqual(["sample.dataTransfer.exports"]);
    });

    test("a bad id or empty label is refused", () => {
      const bad = {
        ...transfer,
        exports: [{ id: "Items", label: " ", operation: "export_items" }],
      };
      expect(paths(app(bad)).length).toBeGreaterThan(0);
    });
  });

  describe("widgets", () => {
    const writeOp = operationWithoutTelegramAdapters({
      id: "add_item",
      access: "write",
      http: { method: "POST", path: "/items" },
    });
    const needsInput = operationWithoutTelegramAdapters({
      id: "get_item",
      input: z.object({ itemId: z.string() }),
      http: { method: "GET", path: "/items/:itemId" },
    });
    const due: ManifestWidget = {
      key: "items_due",
      title: "Items due",
      shape: "stat",
      sizes: ["s", "m"],
      operation: "list_items",
      field: "count",
    };
    const app = (widgets: readonly ManifestWidget[]) =>
      sampleApp({
        manifest: { ...manifest, widgets },
        operations: [operation(), writeOp, needsInput],
      });
    const paths = (candidate: MiniApp) =>
      validateMiniApp(candidate, HOST_VERSION).map((issue) => issue.path);
    const at = ["sample.widgets"];

    test("a read operation that takes no input is accepted, and none is fine", () => {
      expect(paths(app([due]))).toEqual([]);
      expect(paths(app([]))).toEqual([]);
    });

    test.each([
      ["an unknown operation", { operation: "nope" }],
      ["a write operation", { operation: "add_item" }],
      ["an operation that needs input", { operation: "get_item" }],
      ["a bad key", { key: "Items-Due" }],
      ["an empty title", { title: " " }],
      ["no sizes", { sizes: [] }],
      ["a repeated size", { sizes: ["s", "s"] }],
      ["a field that is not a plain name", { field: "a.b" }],
    ] as const)("%s is named at the field", (_rule, change) => {
      expect(paths(app([{ ...due, ...change }]))).toEqual(at);
    });

    test("an unchecked shape or size and a duplicate key are refused", () => {
      expect(paths(app([withUncheckedField(due, "shape", "iframe")]))).toEqual(at);
      expect(paths(app([withUncheckedField(due, "sizes", ["xl"])]))).toEqual(at);
      expect(paths(app([due, due]))).toEqual(at);
    });

    test("an app declares a bounded number of widgets", () => {
      const many = Array.from({ length: WIDGET_LIMITS.perApp + 1 }, (_, index) => ({
        ...due,
        key: `items_${index}`,
      }));
      expect(paths(app(many))).toEqual(at);
    });
  });

  const rejections: ReadonlyArray<{ rule: string; app: () => MiniApp; path: string }> = [
    { rule: "id pattern", app: () => withManifest({ id: "Sample_App" }), path: "Sample_App.id" },
    { rule: "reserved id", app: () => withManifest({ id: "platform" }), path: "platform.id" },
    {
      rule: "tools prefix pattern",
      app: () => withManifest({ mcp: { toolsPrefix: "Sam-ple" } }),
      path: "sample.mcp.toolsPrefix",
    },
    {
      rule: "reserved tools prefix",
      app: () => withManifest({ mcp: { toolsPrefix: "platform" } }),
      path: "sample.mcp.toolsPrefix",
    },
    { rule: "version parses", app: () => withManifest({ version: "1.0" }), path: "sample.version" },
    {
      rule: "min host version parses",
      app: () => withManifest({ minHostVersion: "latest" }),
      path: "sample.minHostVersion",
    },
    {
      rule: "host is new enough",
      app: () => withManifest({ minHostVersion: "0.2.0" }),
      path: "sample.minHostVersion",
    },
    {
      rule: "required and optional are disjoint",
      app: () =>
        withManifest({ permissions: { required: ["search.write"], optional: ["search.write"] } }),
      path: "sample.permissions",
    },
    {
      rule: "permissions are host permissions",
      app: () =>
        withManifest({
          permissions: withUncheckedField(manifest.permissions, "required", ["ghost.write"]),
        }),
      path: "sample.permissions",
    },
    {
      rule: "operation id pattern",
      app: () => sampleApp({ operations: [operation({ id: "ListItems" })] }),
      path: "sample.operations.ListItems.id",
    },
    {
      rule: "tool name length",
      app: () => sampleApp({ operations: [operation({ id: `list_${"x".repeat(60)}` })] }),
      path: `sample.operations.list_${"x".repeat(60)}.id`,
    },
    {
      rule: "operation ids unique",
      app: () =>
        sampleApp({
          operations: [operation(), operation({ http: { method: "POST", path: "/items" } })],
        }),
      path: "sample.operations",
    },
    {
      rule: "routes unique",
      app: () => sampleApp({ operations: [operation(), operation({ id: "get_items" })] }),
      path: "sample.operations",
    },
    {
      rule: "path segments are snake_case",
      app: () =>
        sampleApp({ operations: [operation({ http: { method: "GET", path: "/listItems" } })] }),
      path: "sample.operations.list_items.http.path",
    },
    {
      rule: "an HTTP operation takes an object input",
      app: () => sampleApp({ operations: [operation({ input: z.string() })] }),
      path: "sample.operations.list_items.input",
    },
    {
      rule: "an HTTP operation input has no object-level refinement",
      app: () =>
        sampleApp({
          operations: [operation({ input: z.object({}).refine(() => true) })],
        }),
      path: "sample.operations.list_items.input",
    },
    {
      rule: "every path parameter is an input field",
      app: () =>
        sampleApp({
          operations: [operation({ http: { method: "GET", path: "/items/:itemId" } })],
        }),
      path: "sample.operations.list_items.http.path",
    },
    {
      rule: "the workspace parameter is reserved",
      app: () =>
        sampleApp({
          operations: [operation({ http: { method: "GET", path: "/items/:workspaceId" } })],
        }),
      path: "sample.operations.list_items.http.path",
    },
    {
      rule: "at most one path parameter",
      app: () =>
        sampleApp({
          operations: [operation({ http: { method: "GET", path: "/items/:itemId/:partId" } })],
        }),
      path: "sample.operations.list_items.http.path",
    },
    {
      rule: "telegram command pattern",
      app: () =>
        sampleApp({
          operations: [operation({ telegram: { command: "List-Items", description: "List" } })],
        }),
      path: "sample.operations.list_items.telegram.command",
    },
    {
      rule: "telegram command has adapters",
      app: () =>
        sampleApp({
          operations: [
            operationWithoutTelegramAdapters({
              telegram: { command: "items", description: "List" },
            }),
          ],
        }),
      path: "sample.operations.list_items.telegram",
    },
    {
      rule: "destructive requires confirm",
      app: () => sampleApp({ operations: [operation({ destructive: true })] }),
      path: "sample.operations.list_items.input",
    },
    {
      rule: "published events carry the app prefix",
      app: () => withManifest({ events: { publishes: ["item_changed"], subscribes: [] } }),
      path: "sample.events.publishes",
    },
    {
      rule: "reference contract version",
      app: () => withManifest({ references: withUncheckedField(references, "contractVersion", 2) }),
      path: "sample.references.contractVersion",
    },
    {
      rule: "kind pattern",
      app: () => withReferences({ resourceKinds: [{ ...itemKind, kind: "Item" }] }),
      path: "sample.references.resourceKinds.Item.kind",
    },
    {
      rule: "kinds unique",
      app: () => withReferences({ resourceKinds: [itemKind, itemKind] }),
      path: "sample.references.resourceKinds",
    },
    {
      rule: "path patterns compile",
      app: () => withReferences({ resourceKinds: [{ ...itemKind, pathPatterns: ["^/items/(["] }] }),
      path: "sample.references.resourceKinds.item.pathPatterns",
    },
    {
      rule: "render modes non-empty",
      app: () => withReferences({ resourceKinds: [{ ...itemKind, renderModes: [] }] }),
      path: "sample.references.resourceKinds.item.renderModes",
    },
    {
      rule: "embed mode needs capability embed",
      app: () => withReferences({ capabilities: ["match"] }),
      path: "sample.references.capabilities",
    },
    {
      rule: "capability embed needs an embedder",
      app: () => sampleApp({ embedder: null }),
      path: "sample.references.capabilities",
    },
    {
      rule: "capability match needs resolver.match",
      app: () => sampleApp({ resolver: { resolve: async () => [] } }),
      path: "sample.references.capabilities",
    },
    {
      rule: "resource kinds need a resolver",
      app: () => sampleApp({ resolver: null }),
      path: "sample.references.resourceKinds",
    },
    {
      rule: "link kinds carry the app prefix",
      app: () => withReferences({ linkKinds: [{ ...followsKind, name: "other.follows" }] }),
      path: "sample.references.linkKinds.other.follows",
    },
    {
      rule: "link kinds unique",
      app: () => withReferences({ linkKinds: [followsKind, followsKind] }),
      path: "sample.references.linkKinds",
    },
    {
      rule: "selectors name declared kinds",
      app: () => withReferences({ linkKinds: [{ ...followsKind, from: ["sample/ghost"] }] }),
      path: "sample.references.linkKinds.sample.follows",
    },
    {
      rule: "selectors are well formed",
      app: () => withReferences({ linkKinds: [{ ...followsKind, to: ["sample/item/x"] }] }),
      path: "sample.references.linkKinds.sample.follows",
    },
    {
      rule: "search.write needs a searchable kind",
      app: () => withReferences({ resourceKinds: [{ ...itemKind, searchable: false }] }),
      path: "sample.references.resourceKinds",
    },
    {
      rule: "job id pattern",
      app: () => sampleApp({ jobs: [job("SendDigest")] }),
      path: "sample.jobs.SendDigest.id",
    },
    {
      rule: "job ids unique",
      app: () => sampleApp({ jobs: [job("send_digest"), job("send_digest")] }),
      path: "sample.jobs",
    },
    {
      rule: "a recurring job's input accepts an empty object",
      app: () =>
        sampleApp({ jobs: [recurringJob("digest", HOURLY, z.object({ day: z.string() }))] }),
      path: "sample.jobs.digest.input",
    },
    {
      rule: "a recurring job's cron parses",
      app: () => sampleApp({ jobs: [recurringJob("digest", "every hour")] }),
      path: "sample.jobs.digest.recurring.cron",
    },
    {
      rule: "scheduler.write needs a job",
      app: () => declaringPortPermission("scheduler.write"),
      path: "sample.jobs",
    },
    {
      rule: "email.receive needs a mail receiver",
      app: () => declaringPortPermission("email.receive"),
      path: "sample.mailReceiver",
    },
    {
      rule: "a mail receiver needs email.receive",
      app: () => sampleApp({ mailReceiver }),
      path: "sample.mailReceiver",
    },
    {
      rule: "a subscriber handles a subscribed event",
      app: () => sampleApp({ subscribers: [subscriber(SUBSCRIBED_EVENT)] }),
      path: "sample.subscribers",
    },
    {
      rule: "one subscriber per event",
      app: () => ({
        ...withManifest({ events: { publishes: [], subscribes: [SUBSCRIBED_EVENT] } }),
        subscribers: [subscriber(SUBSCRIBED_EVENT), subscriber(SUBSCRIBED_EVENT)],
      }),
      path: "sample.subscribers",
    },
    {
      rule: "every subscribed event has a subscriber",
      app: () => withManifest({ events: { publishes: [], subscribes: [SUBSCRIBED_EVENT] } }),
      path: "sample.events.subscribes",
    },
    {
      rule: "events.publish needs a published event",
      app: () =>
        declaringPortPermission("events.publish", { events: { publishes: [], subscribes: [] } }),
      path: "sample.events.publishes",
    },
    {
      rule: "files.read needs an accepted type",
      app: () => declaringPortPermission("files.read"),
      path: "sample.files.accept",
    },
    {
      rule: "files.write needs a non-empty accept list",
      app: () => declaringPortPermission("files.write", { files: { accept: [] } }),
      path: "sample.files.accept",
    },
    {
      rule: "accepted types are lowercase type/subtype",
      app: () => withManifest({ files: { accept: ["Image/PNG"] } }),
      path: "sample.files.accept",
    },
    {
      rule: "an accepted type has a subtype",
      app: () => withManifest({ files: { accept: ["image"] } }),
      path: "sample.files.accept",
    },
    {
      rule: "the wildcard is only a subtype",
      app: () => withManifest({ files: { accept: ["*/*"] } }),
      path: "sample.files.accept",
    },
    {
      rule: "accepted types unique",
      app: () => withManifest({ files: { accept: ["image/*", "image/*"] } }),
      path: "sample.files.accept",
    },
  ];

  test.each([...rejections])("rejects: $rule", ({ app, path }) => {
    expect(paths(app())).toContain(path);
  });

  test("a destructive operation with confirm: true is accepted", () => {
    const destructive = operation({
      id: "delete_item",
      destructive: true,
      input: z.object({ itemId: z.string(), confirm: z.literal(true) }),
      http: { method: "DELETE", path: "/items/:itemId" },
    });
    expect(validateMiniApp(sampleApp({ operations: [destructive] }), HOST_VERSION)).toEqual([]);
  });

  test("jobs, subscribers, a mail receiver and accepted file types that fit the manifest are accepted", () => {
    const app: MiniApp = {
      ...declaringPortPermission("email.receive", {
        events: { publishes: ["sample.item_changed"], subscribes: [SUBSCRIBED_EVENT] },
        files: { accept: ["image/*", "application/pdf", "application/vnd.api+json"] },
      }),
      jobs: [job("send_digest"), job("purge_drafts"), recurringJob("hourly_digest", HOURLY)],
      subscribers: [subscriber(SUBSCRIBED_EVENT)],
      mailReceiver,
    };
    expect(validateMiniApp(app, HOST_VERSION, onlyHourly)).toEqual([]);
  });

  test("without a cron parser a recurring job's cron is not checked", () => {
    const app = sampleApp({ jobs: [recurringJob("digest", "every hour")] });
    expect(validateMiniApp(app, HOST_VERSION)).toEqual([]);
  });

  test("an unparseable host version is reported", () => {
    expect(validateMiniApp(sampleApp(), "dev").map((issue) => issue.path)).toContain(
      "host.version",
    );
  });
});

describe("validateCatalog", () => {
  const other = (changes: Partial<MiniAppManifest<HostPermission, HostPermission>>): MiniApp =>
    withManifest({
      id: "other",
      events: { publishes: [], subscribes: [] },
      references: { ...references, linkKinds: [] },
      ...changes,
    });

  test("accepts two distinct apps", () => {
    expect(
      validateCatalog([sampleApp(), other({ mcp: { toolsPrefix: "other" } })], HOST_VERSION),
    ).toEqual([]);
  });

  test("rejects a repeated app id", () => {
    const messages = validateCatalog([sampleApp(), sampleApp()], HOST_VERSION).map(
      (issue) => issue.message,
    );
    expect(messages).toContain("App id sample is registered more than once.");
  });

  test("rejects a tool name shared across apps", () => {
    const messages = validateCatalog(
      [sampleApp(), other({ mcp: { toolsPrefix: "sample" } })],
      HOST_VERSION,
    ).map((issue) => issue.message);
    expect(messages).toContain("Tool name sample_list_items is used by more than one operation.");
  });

  test("rejects a command shared across apps", () => {
    const telegram = { command: "items", description: "List" };
    const first = sampleApp({ operations: [operation({ telegram })] });
    const second: MiniApp = {
      ...other({ mcp: { toolsPrefix: "other" } }),
      operations: [operation({ telegram })],
    };
    const messages = validateCatalog([first, second], HOST_VERSION).map((issue) => issue.message);
    expect(messages).toContain("Command items is used by more than one operation.");
  });
});
