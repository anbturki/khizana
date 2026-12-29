import { NotFoundError } from "@anbase/errors";
import {
  createGrantView,
  type GrantView,
  type HostPermission,
  type HostPortsByPermission,
  type MiniAppAudit,
  type MiniAppMembers,
  PORT_PERMISSIONS,
  requirePermission,
} from "@khizana/host-sdk";
import { ACCESS_MIN_ROLE, type AuditResult } from "@khizana/shared/host";
import type { JudgeUseCases } from "../../ai-judge/application/judge-use-cases";
import type { RecordUseCases } from "../../app-records/application/record-use-cases";
import type { AuditPort } from "../../audit/core/audit-port";
import type { MailDomainUseCases } from "../../email/application/domain-use-cases";
import type { SendMail } from "../../email/application/send-mail";
import type { AppFileUseCases } from "../../files/core/use-case-types";
import type { JobUseCases } from "../../jobs/core/use-case-types";
import type { NotifyUseCases } from "../../notify/core/use-case-types";
import type { SpaceView } from "../../pages/application/page-deps";
import type { SpaceUseCases } from "../../pages/application/space-use-cases";
import type { ReferenceUseCases } from "../../references/core/use-cases";
import type { ReminderUseCases } from "../../reminders/application/reminder-use-cases";
import type { ReviewUseCases } from "../../review-scheduling/application/review-use-cases";
import type { SearchUseCases } from "../../search/core/use-cases";
import type { CallContext } from "../../shared/call-context";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import type { HostPortBinder, HostPortBindInput } from "../core/repositories";

export interface HostPortBinderDeps {
  readonly references: ReferenceUseCases;
  readonly search: Pick<SearchUseCases, "writeDocument" | "removeDocument" | "searchWorkspace">;
  readonly files: AppFileUseCases;
  readonly notify: Pick<NotifyUseCases, "sendNotification">;
  readonly jobs: Pick<JobUseCases, "scheduleJob" | "cancelSchedule" | "publishEvent">;
  readonly reminders: Pick<ReminderUseCases, "satisfy">;
  readonly aiJudge: Pick<JudgeUseCases, "judgeText">;
  readonly reviews: Pick<ReviewUseCases, "record" | "due" | "forget" | "reset">;
  readonly records: Pick<RecordUseCases, "get" | "put" | "remove" | "list">;
  readonly spaces: Pick<SpaceUseCases, "createSpace" | "getSpace" | "updateSpace" | "deleteSpace">;
  readonly mailDomains: MailDomainUseCases;
  readonly mail: SendMail;
  readonly audit: AuditPort;
  readonly membership: MembershipPort;
  readonly clock: () => Date;
}

export interface BoundScope {
  readonly ctx: CallContext;
  readonly app: string;
  /** Checked on every call, so a port kept past its request refuses to act. */
  readonly grants: GrantView;
}

export type Builders<K extends HostPermission> = {
  readonly [P in K]: (scope: BoundScope) => HostPortsByPermission[P];
};

const SEARCH_WRITE = "search.write" satisfies HostPermission;
const REFERENCES_READ = "references.read" satisfies HostPermission;
const REFERENCES_WRITE = "references.write" satisfies HostPermission;
const FILES_READ = "files.read" satisfies HostPermission;
const FILES_WRITE = "files.write" satisfies HostPermission;
const NOTIFY_SEND = "notify.send" satisfies HostPermission;
const SCHEDULER_WRITE = "scheduler.write" satisfies HostPermission;
const EVENTS_PUBLISH = "events.publish" satisfies HostPermission;
const REMINDERS_WRITE = "reminders.write" satisfies HostPermission;
const REVIEW_WRITE = "review.write" satisfies HostPermission;
const AI_JUDGE = "ai.judge" satisfies HostPermission;
const RECORDS_WRITE = "records.write" satisfies HostPermission;
const SPACES_WRITE = "spaces.write" satisfies HostPermission;
const EMAIL_RECEIVE = PORT_PERMISSIONS.emailReceive;
const EMAIL_SEND = PORT_PERMISSIONS.emailSend;
const AUDIT_SUCCESS = "success" satisfies AuditResult;

type ContentPermission = typeof SEARCH_WRITE | typeof REFERENCES_READ | typeof REFERENCES_WRITE;
type FilePermission = typeof FILES_READ | typeof FILES_WRITE;
type MessagingPermission = typeof NOTIFY_SEND | typeof SCHEDULER_WRITE | typeof EVENTS_PUBLISH;
type MemberStatePermission =
  | typeof REMINDERS_WRITE
  | typeof REVIEW_WRITE
  | typeof AI_JUDGE
  | typeof RECORDS_WRITE;

function contentBuilders(deps: HostPortBinderDeps): Builders<ContentPermission> {
  const { references, search } = deps;
  return {
    [SEARCH_WRITE]: ({ ctx, app, grants }) => ({
      async upsert(doc) {
        requirePermission(grants, SEARCH_WRITE);
        await search.writeDocument(ctx, app, doc);
      },
      async remove(ref) {
        requirePermission(grants, SEARCH_WRITE);
        await search.removeDocument(ctx, app, ref);
      },
      async query(text, limit) {
        requirePermission(grants, SEARCH_WRITE);
        const hits = await search.searchWorkspace(ctx, { text, apps: [app], limit });
        return hits.map((hit) => ({
          kind: hit.ref.kind,
          id: hit.ref.id,
          title: hit.card.title,
          snippet: hit.snippet,
          rank: hit.rank,
        }));
      },
    }),
    [REFERENCES_READ]: ({ ctx, app, grants }) => ({
      async resolve(refs) {
        requirePermission(grants, REFERENCES_READ);
        return references.resolveRefs(ctx, { refs });
      },
      async match(input) {
        requirePermission(grants, REFERENCES_READ);
        return references.matchReference(ctx, { input });
      },
      async listLinks(input) {
        requirePermission(grants, REFERENCES_READ);
        const anchor = { app, kind: input.anchor.kind, id: input.anchor.id };
        return references.listLinks(ctx, { ...input, anchor });
      },
    }),
    [REFERENCES_WRITE]: ({ ctx, app, grants }) => ({
      async syncMentions(from, entries) {
        requirePermission(grants, REFERENCES_WRITE);
        return references.syncMentions(ctx, app, { from, entries });
      },
      async link(input) {
        requirePermission(grants, REFERENCES_WRITE);
        const from = { app, kind: input.from.kind, id: input.from.id };
        const created = await references.createLink(ctx, { ...input, from });
        return created.link;
      },
      async unlink(linkId) {
        requirePermission(grants, REFERENCES_WRITE);
        await references.deleteLink(ctx, { linkId }, app);
      },
      async tombstone(target, state) {
        requirePermission(grants, REFERENCES_WRITE);
        return references.tombstoneTarget(ctx, app, { target, state });
      },
    }),
  };
}

function fileBuilders({ files }: HostPortBinderDeps): Builders<FilePermission> {
  return {
    [FILES_READ]: ({ ctx, app, grants }) => ({
      async get(fileId) {
        requirePermission(grants, FILES_READ);
        return files.findAppFile(ctx, app, fileId);
      },
      async listFor(record) {
        requirePermission(grants, FILES_READ);
        return files.listAppFiles(ctx, app, record);
      },
      async read(fileId) {
        requirePermission(grants, FILES_READ);
        return files.readAppFile(ctx, app, fileId);
      },
    }),
    [FILES_WRITE]: ({ ctx, app, grants }) => ({
      async save(input) {
        requirePermission(grants, FILES_WRITE);
        return files.saveFile(ctx, app, input);
      },
      async attach(fileId, record) {
        requirePermission(grants, FILES_WRITE);
        return files.attachFile(ctx, app, fileId, record);
      },
      async remove(fileId) {
        requirePermission(grants, FILES_WRITE);
        await files.removeFile(ctx, app, fileId);
      },
      async removeAllFor(record) {
        requirePermission(grants, FILES_WRITE);
        return files.removeAllFor(ctx, app, record);
      },
    }),
  };
}

function messagingBuilders(deps: HostPortBinderDeps): Builders<MessagingPermission> {
  const { notify, jobs } = deps;
  return {
    [NOTIFY_SEND]: ({ ctx, app, grants }) => ({
      async send(input) {
        requirePermission(grants, NOTIFY_SEND);
        return notify.sendNotification(ctx, app, input);
      },
    }),
    [SCHEDULER_WRITE]: ({ ctx, app, grants }) => ({
      async schedule(input) {
        requirePermission(grants, SCHEDULER_WRITE);
        return jobs.scheduleJob(ctx, app, input);
      },
      async cancel(key) {
        requirePermission(grants, SCHEDULER_WRITE);
        return jobs.cancelSchedule(ctx, app, key);
      },
    }),
    [EVENTS_PUBLISH]: ({ ctx, app, grants }) => ({
      async publish(input) {
        requirePermission(grants, EVENTS_PUBLISH);
        return jobs.publishEvent(ctx, app, input);
      },
    }),
  };
}

export function memberStateBuilders(
  deps: Pick<HostPortBinderDeps, "reminders" | "reviews" | "aiJudge" | "records">,
): Builders<MemberStatePermission> {
  const { reminders, reviews, aiJudge, records } = deps;
  return {
    [REMINDERS_WRITE]: ({ ctx, app, grants }) => ({
      async satisfy(key) {
        requirePermission(grants, REMINDERS_WRITE);
        await reminders.satisfy(ctx, app, key);
      },
    }),
    [AI_JUDGE]: ({ ctx, app, grants }) => ({
      async judge({ rubric, text }) {
        requirePermission(grants, AI_JUDGE);
        return aiJudge.judgeText(ctx, app, { rubricId: rubric, text });
      },
    }),
    [RECORDS_WRITE]: ({ ctx, app, grants }) => ({
      async get(scope, collection, id) {
        requirePermission(grants, RECORDS_WRITE);
        return records.get(ctx, app, scope, collection, id);
      },
      async put(input) {
        requirePermission(grants, RECORDS_WRITE);
        return records.put(ctx, app, input);
      },
      async delete(scope, collection, id, options) {
        requirePermission(grants, RECORDS_WRITE);
        return records.remove(ctx, app, scope, collection, id, options?.expectedVersion);
      },
      async list(scope, collection, page) {
        requirePermission(grants, RECORDS_WRITE);
        return records.list(ctx, app, scope, collection, page);
      },
    }),
    [REVIEW_WRITE]: ({ ctx, app, grants }) => ({
      async record(item, grade) {
        requirePermission(grants, REVIEW_WRITE);
        return reviews.record(ctx, app, item, grade);
      },
      async due(limit) {
        requirePermission(grants, REVIEW_WRITE);
        return reviews.due(ctx, app, limit);
      },
      async forget(item) {
        requirePermission(grants, REVIEW_WRITE);
        await reviews.forget(ctx, app, item);
      },
      async reset() {
        requirePermission(grants, REVIEW_WRITE);
        return reviews.reset(ctx, app);
      },
    }),
  };
}

function spaceBuilders({ spaces }: HostPortBinderDeps): Builders<typeof SPACES_WRITE> {
  const ownedBy = (app: string, space: SpaceView) => {
    if (space.ownerApp !== app) throw new NotFoundError();
    return { id: space.id, name: space.name, rootPageId: space.rootPageId };
  };
  return {
    [SPACES_WRITE]: ({ ctx, app, grants }) => ({
      async create(input) {
        requirePermission(grants, SPACES_WRITE);
        const created = await spaces.createSpace(ctx, { ...input, ownerApp: app });
        return ownedBy(app, created);
      },
      async get(spaceId) {
        requirePermission(grants, SPACES_WRITE);
        try {
          return ownedBy(app, await spaces.getSpace(ctx, spaceId));
        } catch (error) {
          if (error instanceof NotFoundError) return null;
          throw error;
        }
      },
      async update(spaceId, input) {
        requirePermission(grants, SPACES_WRITE);
        ownedBy(app, await spaces.getSpace(ctx, spaceId));
        return ownedBy(app, await spaces.updateSpace(ctx, spaceId, input));
      },
      async remove(spaceId) {
        requirePermission(grants, SPACES_WRITE);
        ownedBy(app, await spaces.getSpace(ctx, spaceId));
        await spaces.deleteSpace(ctx, spaceId);
      },
    }),
  };
}

function mailBuilders(
  deps: HostPortBinderDeps,
): Builders<typeof EMAIL_RECEIVE | typeof EMAIL_SEND> {
  const { mailDomains, mail } = deps;
  return {
    [EMAIL_RECEIVE]: ({ ctx, app, grants }) => ({
      async claim(name) {
        requirePermission(grants, EMAIL_RECEIVE);
        return mailDomains.claim(ctx, app, name);
      },
      async release(name) {
        requirePermission(grants, EMAIL_RECEIVE);
        return mailDomains.release(ctx, app, name);
      },
      async list() {
        requirePermission(grants, EMAIL_RECEIVE);
        return mailDomains.list(ctx, app);
      },
      async check(name) {
        requirePermission(grants, EMAIL_RECEIVE);
        return mailDomains.check(ctx, app, name);
      },
      async provision(name) {
        requirePermission(grants, EMAIL_RECEIVE);
        return mailDomains.provision(ctx, app, name);
      },
      async routeAddress(address) {
        requirePermission(grants, EMAIL_RECEIVE);
        return mailDomains.routeAddress(ctx, app, address);
      },
      async unrouteAddress(address) {
        requirePermission(grants, EMAIL_RECEIVE);
        return mailDomains.unrouteAddress(ctx, app, address);
      },
    }),
    [EMAIL_SEND]: ({ ctx, app, grants }) => ({
      async send(message, options) {
        requirePermission(grants, EMAIL_SEND);
        return mail.send(ctx, app, message, options);
      },
    }),
  };
}

function portBuilders(deps: HostPortBinderDeps): Builders<HostPermission> {
  return {
    ...spaceBuilders(deps),
    ...mailBuilders(deps),
    ...contentBuilders(deps),
    ...fileBuilders(deps),
    ...messagingBuilders(deps),
    ...memberStateBuilders(deps),
  };
}

function setPort<K extends HostPermission>(
  ports: Partial<HostPortsByPermission>,
  permission: K,
  port: HostPortsByPermission[K],
): void {
  ports[permission] = port;
}

function appAudit(deps: HostPortBinderDeps, ctx: CallContext, app: string): MiniAppAudit {
  return {
    async record(input) {
      await deps.audit.append({
        workspaceId: ctx.workspaceId,
        actor: ctx.actor,
        action: `${app}.${input.target.kind}.${input.verb}`,
        app,
        target: { kind: input.target.kind, id: input.target.id },
        result: AUDIT_SUCCESS,
        reason: null,
        source: ctx.source,
        requestId: ctx.requestId,
        occurredAt: deps.clock(),
        summary: input.summary ?? {},
      });
    },
  };
}

function workspaceMembers(membership: MembershipPort, ctx: CallContext): MiniAppMembers {
  return {
    async isMember(userId) {
      const requirement = { workspaceId: ctx.workspaceId, userId, minRole: ACCESS_MIN_ROLE.read };
      try {
        await membership.require(requirement);
        return true;
      } catch (error) {
        if (error instanceof NotFoundError) return false;
        throw error;
      }
    },
  };
}

/** Hands an operation only the ports its installation was granted, for one request. */
export function createHostPortBinder(deps: HostPortBinderDeps): HostPortBinder {
  const builders = portBuilders(deps);
  return {
    bind(input: HostPortBindInput) {
      const app = input.manifest.id;
      const snapshot = createGrantView(input.granted);
      let active = true;
      const grants: GrantView = { has: (permission) => active && snapshot.has(permission) };
      const scope: BoundScope = { ctx: input.ctx, app, grants };

      const declared = [
        ...input.manifest.permissions.required,
        ...input.manifest.permissions.optional,
      ];
      const ports: Partial<HostPortsByPermission> = {};
      for (const permission of declared) {
        if (snapshot.has(permission)) setPort(ports, permission, builders[permission](scope));
      }

      return {
        ports,
        permissions: grants,
        audit: appAudit(deps, input.ctx, app),
        members: workspaceMembers(deps.membership, input.ctx),
        release: () => {
          active = false;
        },
      };
    },
  };
}
