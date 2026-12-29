import { NotFoundError } from "@anbase/errors";
import {
  DEFAULT_HOME,
  DEFAULT_WIDGET_SIZE,
  PLATFORM_APP,
  WIDGET_LIMITS,
  type WidgetSize,
  type WidgetSource,
  type WidgetSourceColumns,
  widgetSourceColumns,
  widgetSourceKey,
} from "@khizana/shared/host";
import { HOME_AUDIT_ACTIONS, type HomeAuditAction } from "../../audit/core/audit-actions";
import type { AuditTarget } from "../../audit/core/audit-port";
import { type AuditedOutcome, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import { auditDepsOf, homeAccess, layoutView, type WidgetUseCaseDeps } from "./widget-deps";
import {
  duplicateWidget,
  findWidget,
  homeTarget,
  invalid,
  limitReached,
  moved,
  renumber,
  requireWidgetId,
  sizeNotAllowed,
  widgetTarget,
} from "./widget-rules";
import type { CallerReach } from "./widget-sources";
import type { NewWidget, StoredWidget, WidgetTxScope } from "./widget-store";
import {
  describe,
  galleryOf,
  resolveSources,
  type WidgetGallery,
  type WidgetView,
} from "./widget-views";

export interface AddWidgetInput {
  readonly source: WidgetSource;
  readonly size?: WidgetSize;
}

/** A new place, a new size, or both, applied as one change. */
export interface WidgetArrangement {
  readonly position?: number;
  readonly size?: WidgetSize;
}

interface PlannedWidget {
  readonly columns: WidgetSourceColumns;
  readonly size: WidgetSize;
}

interface LayoutChange {
  readonly action: HomeAuditAction;
  readonly target: AuditTarget;
  run(tx: WidgetTxScope, layout: readonly StoredWidget[]): Promise<AuditedOutcome<null>>;
}

function chosenSize(requested: WidgetSize | undefined, allowed: readonly WidgetSize[]): WidgetSize {
  if (requested !== undefined) {
    if (!allowed.includes(requested)) throw sizeNotAllowed(allowed);
    return requested;
  }
  if (allowed.includes(DEFAULT_WIDGET_SIZE)) return DEFAULT_WIDGET_SIZE;
  const [first] = allowed;
  if (first === undefined) throw new NotFoundError();
  return first;
}

function checkBatch(inputs: readonly AddWidgetInput[]): void {
  if (inputs.length === 0 || inputs.length > WIDGET_LIMITS.perBatch) {
    throw invalid("widgets", `Add 1 to ${WIDGET_LIMITS.perBatch} widgets at a time.`);
  }
}

function checkNoDuplicates(layout: readonly StoredWidget[], planned: readonly PlannedWidget[]) {
  const keys = [...layout, ...planned.map((widget) => widget.columns)].map(widgetSourceKey);
  if (new Set(keys).size !== keys.length) throw duplicateWidget();
}

/** An app the member hid from their lists offers nothing new; widgets already placed stay. */
function isHiddenApp(columns: WidgetSourceColumns, reach: CallerReach): boolean {
  if (columns.app === PLATFORM_APP) return false;
  return reach.apps.get(columns.app)?.shown === false;
}

function checkArrangement(arrangement: WidgetArrangement): void {
  if (arrangement.position === undefined && arrangement.size === undefined) {
    throw invalid("", "Send a position, a size or both.");
  }
}

function isDefaultHome(layout: readonly StoredWidget[]): boolean {
  if (layout.length !== DEFAULT_HOME.length) return false;
  return DEFAULT_HOME.every((widget, position) => {
    const row = layout[position];
    if (row === undefined || row.size !== widget.size) return false;
    return widgetSourceKey(row) === widgetSourceKey(widgetSourceColumns(widget.source));
  });
}

/** The member's home: an ordered flow of widgets, each naming its source by id. */
export function createWidgetUseCases(deps: WidgetUseCaseDeps) {
  const { sources } = deps;
  const auditDeps = auditDepsOf(deps);

  function defaultRows(ctx: CallContext, memberId: string): NewWidget[] {
    return DEFAULT_HOME.map((widget, position) => ({
      id: deps.newId(),
      workspaceId: ctx.workspaceId,
      memberId,
      ...widgetSourceColumns(widget.source),
      size: widget.size,
      position,
    }));
  }

  /**
   * The first time a member's home is read or changed it gets the default, once: a home that
   * already holds widgets keeps them, and a home emptied later stays empty.
   */
  async function ensureInitialized(ctx: CallContext, memberId: string): Promise<void> {
    const { workspaceId } = ctx;
    if (await deps.widgets.isInitialized(workspaceId, memberId)) return;
    await runAudited(auditDeps, ctx, {
      action: HOME_AUDIT_ACTIONS.initialized,
      app: PLATFORM_APP,
      target: homeTarget(memberId),
      async run(tx) {
        await tx.widgets.lockLayout(workspaceId, memberId);
        if (await tx.widgets.isInitialized(workspaceId, memberId)) return unchanged(null);
        await tx.widgets.markInitialized(workspaceId, memberId, deps.now());
        const layout = await tx.widgets.listLayout(workspaceId, memberId);
        if (layout.length > 0) return unchanged(null);
        await tx.widgets.insertWidgets(defaultRows(ctx, memberId));
        return changed(null);
      },
    });
  }

  async function listHomeWidgets(ctx: CallContext): Promise<readonly WidgetView[]> {
    const member = await homeAccess(deps, ctx);
    await ensureInitialized(ctx, member.userId);
    return layoutView(deps, ctx, member.userId);
  }

  async function listWidgetKinds(ctx: CallContext): Promise<WidgetGallery> {
    await homeAccess(deps, ctx);
    const [reach, spaces] = await Promise.all([
      sources.reach(ctx),
      sources.liveSpaces(ctx.workspaceId),
    ]);
    return galleryOf(reach, spaces);
  }

  async function changeLayout(ctx: CallContext, memberId: string, change: LayoutChange) {
    const { workspaceId } = ctx;
    await ensureInitialized(ctx, memberId);
    await runAudited(auditDeps, ctx, {
      action: change.action,
      app: PLATFORM_APP,
      target: change.target,
      async run(tx) {
        await tx.widgets.lockLayout(workspaceId, memberId);
        return change.run(tx, await tx.widgets.listLayout(workspaceId, memberId));
      },
    });
    return layoutView(deps, ctx, memberId);
  }

  async function plan(
    ctx: CallContext,
    inputs: readonly AddWidgetInput[],
  ): Promise<PlannedWidget[]> {
    const columns = inputs.map((input) => widgetSourceColumns(input.source));
    const resolved = await resolveSources(sources, ctx, columns);
    return inputs.map((input, index) => {
      const source = columns[index];
      if (source === undefined || isHiddenApp(source, resolved.reach)) throw new NotFoundError();
      const described = describe(source, resolved);
      if (!described.available) throw new NotFoundError();
      return { columns: source, size: chosenSize(input.size, described.sizes) };
    });
  }

  /** Adds at the end of the home, in the order given; all or none. */
  async function addHomeWidgets(
    ctx: CallContext,
    inputs: readonly AddWidgetInput[],
  ): Promise<readonly WidgetView[]> {
    const member = await homeAccess(deps, ctx);
    checkBatch(inputs);
    const planned = await plan(ctx, inputs);
    return changeLayout(ctx, member.userId, {
      action: HOME_AUDIT_ACTIONS.widgetsAdded,
      target: homeTarget(member.userId),
      async run(tx, layout) {
        if (layout.length + planned.length > WIDGET_LIMITS.perMember) throw limitReached();
        checkNoDuplicates(layout, planned);
        const rows: NewWidget[] = planned.map((widget, index) => ({
          id: deps.newId(),
          workspaceId: ctx.workspaceId,
          memberId: member.userId,
          ...widget.columns,
          size: widget.size,
          position: layout.length + index,
        }));
        await tx.widgets.insertWidgets(rows);
        const summary = {
          widgetIds: rows.map((row) => row.id),
          kinds: rows.map((row) => row.kind),
        };
        return changed(null, { summary });
      },
    });
  }

  async function allowedSizes(ctx: CallContext, memberId: string, id: string) {
    const current = findWidget(await deps.widgets.listLayout(ctx.workspaceId, memberId), id);
    return describe(current, await resolveSources(sources, ctx, [current])).sizes;
  }

  /** Moves and resizes one widget under one lock, in one transaction, with one audit row. */
  async function arrangeHomeWidget(
    ctx: CallContext,
    widgetId: string,
    arrangement: WidgetArrangement,
  ): Promise<readonly WidgetView[]> {
    const id = requireWidgetId(widgetId);
    const member = await homeAccess(deps, ctx);
    checkArrangement(arrangement);
    const { position, size } = arrangement;
    if (size !== undefined) {
      const allowed = await allowedSizes(ctx, member.userId, id);
      if (!allowed.includes(size)) throw sizeNotAllowed(allowed);
    }
    return changeLayout(ctx, member.userId, {
      action: HOME_AUDIT_ACTIONS.widgetArranged,
      target: widgetTarget(id),
      async run(tx, layout) {
        const widget = findWidget(layout, id);
        const placements = position === undefined ? [] : renumber(moved(layout, id, position));
        const resized = size !== undefined && size !== widget.size;
        if (placements.length === 0 && !resized) return unchanged(null);
        await tx.widgets.place(ctx.workspaceId, member.userId, placements);
        if (resized) await tx.widgets.setSize(ctx.workspaceId, member.userId, id, size);
        const summary = { moved: placements.length > 0, resizedTo: resized ? size : null };
        return changed(null, { summary });
      },
    });
  }

  async function removeHomeWidget(
    ctx: CallContext,
    widgetId: string,
  ): Promise<readonly WidgetView[]> {
    const id = requireWidgetId(widgetId);
    const member = await homeAccess(deps, ctx);
    return changeLayout(ctx, member.userId, {
      action: HOME_AUDIT_ACTIONS.widgetRemoved,
      target: widgetTarget(id),
      async run(tx, layout) {
        const widget = findWidget(layout, id);
        const rest = layout.filter((candidate) => candidate.id !== id);
        await tx.widgets.deleteWidgets(ctx.workspaceId, member.userId, [id]);
        await tx.widgets.place(ctx.workspaceId, member.userId, renumber(rest));
        return changed(null, { summary: { kind: widget.kind } });
      },
    });
  }

  /** Puts the member's home back to the default a new member's starts with. */
  async function resetHome(ctx: CallContext): Promise<readonly WidgetView[]> {
    const member = await homeAccess(deps, ctx);
    return changeLayout(ctx, member.userId, {
      action: HOME_AUDIT_ACTIONS.reset,
      target: homeTarget(member.userId),
      async run(tx, layout) {
        if (isDefaultHome(layout)) return unchanged(null);
        const ids = layout.map((widget) => widget.id);
        await tx.widgets.deleteWidgets(ctx.workspaceId, member.userId, ids);
        await tx.widgets.insertWidgets(defaultRows(ctx, member.userId));
        return changed(null, { summary: { removed: ids.length } });
      },
    });
  }

  return {
    listHomeWidgets,
    listWidgetKinds,
    addHomeWidgets,
    arrangeHomeWidget,
    removeHomeWidget,
    resetHome,
  };
}

export type WidgetUseCases = ReturnType<typeof createWidgetUseCases>;
