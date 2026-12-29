import { ConflictError, NotFoundError } from "@anbase/errors";
import type { MentionDiff, MentionEntry } from "@khizana/host-sdk";
import { formatRef, type LinkKind, PLATFORM_APP, type ResourceRef } from "@khizana/shared/host";
import { LINK_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import type { ReferenceTxScope } from "./link-repository";
import {
  type CreatedLink,
  type CreateLinkInput,
  canonicalEnds,
  EDITOR,
  invalid,
  isContentKind,
  linkTarget,
  MANUAL_ORIGIN,
  mentionKey,
  ownedBy,
  type ReferenceUseCaseDeps,
  requireAccessible,
  requireGranted,
  requireRole,
  resolveContext,
  type SyncMentionsInput,
  sameResource,
  type TombstoneInput,
  toLinkView,
  unversioned,
  VERSIONS,
} from "./reference-rules";
import { type LinkKindRule, matchesSelector } from "./resolver-registry-port";

/** Every change to the link graph; each one checks membership, role and both ends first. */
export function createLinkWrites(deps: ReferenceUseCaseDeps) {
  const { appAccess, registry, guarded, links, limits } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  function linkRule(kind: LinkKind): LinkKindRule {
    const rule = registry.linkKind(kind);
    if (rule === null) throw invalid("kind", "This link kind is not known.");
    if (isContentKind(rule.name)) {
      throw invalid("kind", "This link kind follows content and cannot be created by hand.");
    }
    return rule;
  }

  function checkEnds(rule: LinkKindRule, input: CreateLinkInput): void {
    const fromAllowed = rule.from === null || matchesSelector(rule.from, input.from);
    const toAllowed = rule.to === null || matchesSelector(rule.to, input.to);
    if (!fromAllowed) throw invalid("from", "This link kind cannot start here.");
    if (!toAllowed) throw invalid("to", "This link kind cannot point here.");
    if (sameResource(input.from, input.to)) throw invalid("to", "A link needs two resources.");
    if (input.to.version === undefined) return;
    if (!registry.capabilities(input.to.app).has(VERSIONS)) {
      throw invalid("to.version", "This app does not keep versions.");
    }
    if (rule.symmetric) throw invalid("to.version", "A two-way link cannot pin a version.");
  }

  async function checkMaxOutgoing(
    scope: ReferenceTxScope,
    ctx: CallContext,
    rule: LinkKindRule,
    from: ResourceRef,
  ): Promise<void> {
    if (rule.maxOutgoing === null) return;
    const count = await scope.links.countOutgoing(ctx.workspaceId, from, rule.name);
    if (count > rule.maxOutgoing) {
      throw new ConflictError("This resource already has the most links of this kind.");
    }
  }

  async function createLink(ctx: CallContext, input: CreateLinkInput): Promise<CreatedLink> {
    const access = await appAccess.forCaller(ctx);
    requireRole(access, EDITOR);
    const rule = linkRule(input.kind);
    requireAccessible(access, input.from.app);
    requireAccessible(access, input.to.app);
    checkEnds(rule, input);
    const from = unversioned(input.from);
    await requireGranted(guarded, resolveContext(ctx, access.role), [from, input.to], access);
    const ends = canonicalEnds(rule, from, input.to);

    return runAudited(auditDeps, ctx, {
      action: LINK_AUDIT_ACTIONS.created,
      app: PLATFORM_APP,
      target: null,
      run: async (scope) => {
        const cycles =
          rule.acyclic &&
          (await scope.links.wouldCycle(
            ctx.workspaceId,
            ends.from,
            ends.to,
            rule.name,
            limits.acyclicMaxDepth,
          ));
        if (cycles) throw new ConflictError("This link would make a loop.");
        const inserted = await scope.links.insert(ctx.workspaceId, {
          ...ends,
          kind: rule.name,
          origin: MANUAL_ORIGIN,
          createdBy: ctx.actor.id,
        });
        const view: CreatedLink = { link: toLinkView(inserted.link), created: inserted.created };
        if (!inserted.created) return unchanged(view);
        await checkMaxOutgoing(scope, ctx, rule, ends.from);
        return changed(view, {
          target: linkTarget(inserted.link.id),
          summary: { from: formatRef(ends.from), to: formatRef(ends.to), kind: rule.name },
        });
      },
    });
  }

  /** `ownerApp` limits the call to links from that app's own resources. */
  async function deleteLink(
    ctx: CallContext,
    input: { readonly linkId: string },
    ownerApp?: string,
  ): Promise<void> {
    const access = await appAccess.forCaller(ctx);
    requireRole(access, EDITOR);
    const link = await links.findById(ctx.workspaceId, input.linkId);
    if (link === null) throw new NotFoundError();
    const outsideOwner = ownerApp !== undefined && link.from.app !== ownerApp;
    if (outsideOwner) throw new NotFoundError();
    requireAccessible(access, link.from.app);
    await requireGranted(guarded, resolveContext(ctx, access.role), [link.from], access);
    if (link.origin !== MANUAL_ORIGIN) {
      throw new ConflictError("This link follows the content that makes it; edit that instead.");
    }

    await runAudited(auditDeps, ctx, {
      action: LINK_AUDIT_ACTIONS.deleted,
      app: PLATFORM_APP,
      target: linkTarget(link.id),
      run: async (scope) => {
        const removed = await scope.links.softDelete(ctx.workspaceId, link.id, deps.clock());
        if (!removed) return unchanged(undefined);
        return changed(undefined, {
          summary: { from: formatRef(link.from), to: formatRef(link.to), kind: link.kind },
        });
      },
    });
  }

  function wantedMentions(source: ResourceRef, entries: readonly MentionEntry[]) {
    const byKey = new Map<string, MentionEntry>();
    for (const entry of entries) {
      if (sameResource(entry.to, source)) continue;
      const keepsVersion = registry.capabilities(entry.to.app).has(VERSIONS);
      const to = keepsVersion ? entry.to : unversioned(entry.to);
      byKey.set(mentionKey(entry), { to, kind: entry.kind });
    }
    return [...byKey.values()];
  }

  /** Only the app that owns `from` may call this: it asserts what its own content mentions. */
  async function syncMentions(
    ctx: CallContext,
    app: string,
    input: SyncMentionsInput,
  ): Promise<MentionDiff> {
    const access = await appAccess.forCaller(ctx);
    requireRole(access, EDITOR);
    requireAccessible(access, app);
    if (registry.resourceKind(app, input.from.kind) === null) {
      throw invalid("from.kind", "This app declares no such kind.");
    }
    if (input.entries.length > limits.mentionsPerSync) {
      throw invalid("entries", `At most ${limits.mentionsPerSync} mentions per save.`);
    }
    const source = ownedBy(app, input.from);
    const wanted = wantedMentions(source, input.entries);
    const cards = await guarded.cards(
      resolveContext(ctx, access.role),
      wanted.map((entry) => entry.to),
      access.accessible,
    );
    const visible = wanted.filter((entry) => cards.has(formatRef(entry.to)));

    return runAudited(auditDeps, ctx, {
      action: LINK_AUDIT_ACTIONS.mentionsSynced,
      app,
      target: { kind: source.kind, id: source.id },
      run: async (scope) => {
        const changes = await scope.links.replaceMentions(
          ctx.workspaceId,
          source,
          visible,
          ctx.actor.id,
        );
        const diff: MentionDiff = { added: changes.added, removed: changes.removed };
        const changedCount = changes.added.length + changes.removed.length + changes.updated.length;
        if (!changedCount) return unchanged(diff);
        return changed(diff, {
          summary: {
            added: changes.added.map(formatRef),
            removed: changes.removed.map(formatRef),
            updated: changes.updated.map(formatRef),
          },
        });
      },
    });
  }

  /** Only the app that owns the target may mark it deleted or live again. */
  async function tombstoneTarget(
    ctx: CallContext,
    app: string,
    input: TombstoneInput,
  ): Promise<number> {
    const access = await appAccess.forCaller(ctx);
    requireRole(access, EDITOR);
    requireAccessible(access, app);
    const target = ownedBy(app, input.target);

    return runAudited(auditDeps, ctx, {
      action: LINK_AUDIT_ACTIONS.targetTombstoned,
      app,
      target: { kind: target.kind, id: target.id },
      run: async (scope) => {
        const count = await scope.links.setTargetState(ctx.workspaceId, target, input.state);
        if (!count) return unchanged(0);
        return changed(count, { summary: { state: input.state, links: count } });
      },
    });
  }

  return { createLink, deleteLink, syncMentions, tombstoneTarget };
}
