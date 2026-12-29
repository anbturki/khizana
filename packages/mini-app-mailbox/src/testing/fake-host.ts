import { ConflictError, NotFoundError, RateLimitedError, UnprocessableError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import {
  type Actor,
  APP_RECORD_ERROR_CODES,
  APP_RECORD_LIMITS,
  APP_RECORD_NAME_PATTERN,
  type AppRecord,
  type AuditSource,
  createGrantView,
  type HostPermission,
  type HostPortsByPermission,
  type InboundMail,
  type MailDomainStatus,
  type MailReceiveResult,
  type MailReceiver,
  type MiniApp,
  type MiniAppAuditInput,
  type MiniAppContext,
  type MiniAppMailDomains,
  type MiniAppMailSender,
  type MiniAppRecords,
  type MiniAppSettings,
  type NotifyInput,
  type OperationSpec,
  type PublishEventInput,
  type SendMailInput,
  type SendMailOptions,
  toCallable,
  type WorkspaceRole,
} from "@khizana/host-sdk";
import type { z } from "zod";
import { mailboxApp } from "../index";

export interface Caller {
  readonly workspaceId: string;
  readonly actorId: string;
  readonly source: AuditSource;
  readonly role: WorkspaceRole;
  readonly grants?: readonly HostPermission[];
  readonly settings?: MiniAppSettings;
}

export const DEFAULT_GRANTS: readonly HostPermission[] = [
  "records.write",
  "events.publish",
  "notify.send",
  "email.receive",
  "email.send",
];
export const PROVISIONED_DOMAINS = new Set(["agent.example.test", "mail.example.test"]);
export const REJECTED_SUFFIX = "@rejected.test";
export const MAIL_DOMAIN_OPS = [
  "claim",
  "release",
  "list",
  "check",
  "provision",
  "route",
  "unroute",
] as const;
export type MailDomainOp = (typeof MAIL_DOMAIN_OPS)[number];
const [CLAIM, RELEASE, LIST, CHECK, PROVISION, ROUTE, UNROUTE] = MAIL_DOMAIN_OPS;
const EMAIL_ACTOR_ID = "host.email-in";
const EMAIL_SOURCE = "email" satisfies AuditSource;
const GRANTER_USER_ID = "user-owner";
const HOUR_MS = 3_600_000;

export type MailContent = Omit<InboundMail, "id">;

/** A fresh host message id, for mail that must count as a new delivery even with the same content. */
export function newInboundId(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
}

/** Stable across retries, as the host's id is: SHA-256 hex of the content. */
async function inboundIdOf(mail: MailContent): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(JSON.stringify(mail)));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface MailDomainCall {
  readonly workspaceId: string;
  readonly op: MailDomainOp;
  readonly name: string | null;
}

export interface SentCall {
  readonly workspaceId: string;
  readonly actorId: string;
  readonly at: Date;
  readonly message: SendMailInput;
  readonly options: SendMailOptions;
}

const encoder = new TextEncoder();

function invalid(path: string, message: string, code?: string): UnprocessableError {
  return new UnprocessableError([{ path, message }], "Validation failed.", undefined, code);
}

/**
 * One shared table for every caller, bound per workspace the way the host binds the real records port,
 * and refusing what the real one refuses: a bad name, a record over the byte limit, an app over its quota.
 */
export function createFakeHost(start: Date) {
  let now = start;
  const rows = new Map<string, AppRecord>();
  const audits: MiniAppAuditInput[] = [];
  const events: PublishEventInput[] = [];
  const notices: NotifyInput[] = [];
  const domainCalls: MailDomainCall[] = [];
  const sends: SentCall[] = [];
  const domainStatus = new Map<string, MailDomainStatus>();
  const provisionedHere = new Set<string>();
  const logger = createLogger({ name: "mailbox-test", level: "silent" });
  const app: MiniApp = mailboxApp({ logger, clock: () => now });

  function recordsFor(caller: Pick<Caller, "workspaceId">): MiniAppRecords {
    const base = (scope: string, collection: string) =>
      `${caller.workspaceId}|${scope}|${collection}|`;
    return {
      async get(scope, collection, id) {
        return rows.get(base(scope, collection) + id) ?? null;
      },
      async put(input) {
        if (!APP_RECORD_NAME_PATTERN.test(input.collection))
          throw invalid("collection", "Not a valid name.");
        if (!APP_RECORD_NAME_PATTERN.test(input.id)) throw invalid("id", "Not a valid name.");
        const bytes = encoder.encode(JSON.stringify(input.data)).length;
        if (bytes > APP_RECORD_LIMITS.maxBytes) {
          throw invalid("data", "A record is too large.", APP_RECORD_ERROR_CODES.tooLarge);
        }
        const key = base(input.scope, input.collection) + input.id;
        const current = rows.get(key)?.version ?? 0;
        const held = [...rows.keys()].filter((row) =>
          row.startsWith(`${caller.workspaceId}|`),
        ).length;
        if (current === 0 && held >= APP_RECORD_LIMITS.maxPerApp) {
          throw invalid(
            "collection",
            "An app holds too many records.",
            APP_RECORD_ERROR_CODES.quotaExceeded,
          );
        }
        if (input.expectedVersion !== undefined && input.expectedVersion !== current) {
          throw new ConflictError("conflict");
        }
        const record: AppRecord = {
          collection: input.collection,
          id: input.id,
          scope: input.scope,
          data: input.data,
          version: current + 1,
          updatedAt: now,
        };
        rows.set(key, record);
        return record;
      },
      async delete(scope, collection, id, options = {}) {
        const key = base(scope, collection) + id;
        const stored = rows.get(key);
        if (stored === undefined) return false;
        if (options.expectedVersion !== undefined && options.expectedVersion !== stored.version) {
          throw new ConflictError("conflict");
        }
        return rows.delete(key);
      },
      async list(scope, collection, page = {}) {
        const prefix = base(scope, collection);
        const limit = page.limit ?? 50;
        const after = page.after;
        const matching = [...rows.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .map(([, record]) => record)
          .filter((record) => after === undefined || record.id > after)
          .sort((a, b) => (a.id < b.id ? -1 : 1));
        const shown = matching.slice(0, limit);
        const last = shown.at(-1);
        const next = matching.length > limit && last !== undefined ? last.id : null;
        return { records: shown, next };
      },
    };
  }

  const unclaimed = (name: string): MailDomainStatus => ({
    name,
    inboundReady: false,
    sendingReady: false,
    checkedAt: null,
  });

  /** Claims only the provisioned names; readiness turns on at the first check. */
  function mailDomainsFor(caller: Pick<Caller, "workspaceId">): MiniAppMailDomains {
    const key = (name: string) => `${caller.workspaceId}|${name}`;
    const called = (op: MailDomainOp, name: string | null) =>
      domainCalls.push({ workspaceId: caller.workspaceId, op, name });
    return {
      async claim(name) {
        called(CLAIM, name);
        const provisioned = PROVISIONED_DOMAINS.has(name) || provisionedHere.has(key(name));
        if (!provisioned) throw new NotFoundError("Not set up for mail here.");
        const status = domainStatus.get(key(name)) ?? unclaimed(name);
        domainStatus.set(key(name), status);
        return status;
      },
      async release(name) {
        called(RELEASE, name);
        return domainStatus.delete(key(name));
      },
      async list() {
        called(LIST, null);
        const prefix = key("");
        return [...domainStatus.entries()]
          .filter(([held]) => held.startsWith(prefix))
          .map(([, status]) => status);
      },
      async check(name) {
        called(CHECK, name);
        if (!domainStatus.has(key(name))) throw new NotFoundError();
        const status = { name, inboundReady: true, sendingReady: true, checkedAt: now };
        domainStatus.set(key(name), status);
        return status;
      },
      async provision(name) {
        called(PROVISION, name);
        provisionedHere.add(key(name));
        return domainStatus.get(key(name)) ?? unclaimed(name);
      },
      async routeAddress(address) {
        called(ROUTE, address);
      },
      async unrouteAddress(address) {
        called(UNROUTE, address);
      },
    };
  }

  /** Counts each connection's sends in the last hour and refuses past the limit it is given. */
  function senderFor(caller: Caller): MiniAppMailSender {
    return {
      async send(message, options) {
        const since = now.getTime() - HOUR_MS;
        const used = sends.filter(
          (sent) =>
            sent.workspaceId === caller.workspaceId &&
            sent.actorId === caller.actorId &&
            sent.at.getTime() > since,
        ).length;
        if (used >= options.perHourLimit) throw new RateLimitedError(HOUR_MS);
        sends.push({
          workspaceId: caller.workspaceId,
          actorId: caller.actorId,
          at: now,
          message,
          options,
        });
        const all = [...message.to, ...(message.cc ?? []), ...(message.bcc ?? [])];
        const rejected = all.filter((recipient) => recipient.endsWith(REJECTED_SUFFIX));
        const accepted = all.filter((recipient) => !rejected.includes(recipient));
        return { messageId: `<sent-${sends.length}@fake.test>`, accepted, rejected };
      },
    };
  }

  function portsFor(caller: Caller) {
    const granted = new Set(caller.grants ?? DEFAULT_GRANTS);
    const ports: Partial<HostPortsByPermission> = {};
    const grant = <K extends HostPermission>(permission: K, port: HostPortsByPermission[K]) => {
      if (granted.has(permission)) ports[permission] = port;
    };
    grant("records.write", recordsFor(caller));
    grant("events.publish", {
      async publish(input) {
        events.push(input);
        return { eventId: `event-${events.length}` };
      },
    });
    grant("notify.send", {
      async send(input) {
        notices.push(input);
        return { notified: 1 };
      },
    });
    grant("email.receive", mailDomainsFor(caller));
    grant("email.send", senderFor(caller));
    return { granted: [...granted], ports };
  }

  function memberActor(caller: Caller): Actor {
    return { kind: "mcp_client", id: caller.actorId, userId: null, label: caller.actorId };
  }

  function contextFor(
    caller: Caller,
    actor: Actor = memberActor(caller),
  ): MiniAppContext<never, HostPermission> {
    const { granted, ports } = portsFor(caller);
    return {
      workspaceId: caller.workspaceId,
      app: app.manifest.id,
      actor,
      role: caller.role,
      requestId: "request-1",
      source: caller.source,
      settings: caller.settings ?? {},
      permissions: createGrantView(granted),
      ports,
      audit: { record: async (input) => void audits.push(input) },
      members: { isMember: async () => true },
    };
  }

  /** Hands mail to the app's receiver the way the inbound worker does: as the system actor, for the granter. */
  async function deliver(workspaceId: string, mail: MailContent): Promise<MailReceiveResult> {
    const receiver: MailReceiver<never, HostPermission> | undefined = app.mailReceiver;
    if (receiver === undefined) throw new Error("no mail receiver");
    const caller: Caller = {
      workspaceId,
      actorId: EMAIL_ACTOR_ID,
      source: EMAIL_SOURCE,
      role: "owner",
    };
    const actor: Actor = {
      kind: "system",
      id: EMAIL_ACTOR_ID,
      userId: GRANTER_USER_ID,
      label: EMAIL_ACTOR_ID,
    };
    return receiver.handle(contextFor(caller, actor), { ...mail, id: await inboundIdOf(mail) });
  }

  /** Runs an operation the way the host does: input parsed by its schema, output checked against its own. */
  async function run<I extends z.ZodType, O extends z.ZodType>(
    caller: Caller,
    spec: OperationSpec<I, O>,
    input: z.input<I>,
  ): Promise<z.output<O>> {
    const found = app.operations.find((operation) => operation.spec.id === spec.id);
    if (found === undefined) throw new Error(`no operation ${spec.id}`);
    const output = await toCallable(found).handle(contextFor(caller), spec.input.parse(input));
    return spec.output.parse(output);
  }

  return {
    app,
    audits,
    events,
    logger,
    notices,
    domainCalls,
    sends,
    contextFor,
    deliver,
    recordsFor,
    run,
    setNow: (next: Date) => {
      now = next;
    },
  };
}
