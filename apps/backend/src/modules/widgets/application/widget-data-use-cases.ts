import { ForbiddenError, NotFoundError } from "@anbase/errors";
import {
  MINI_APP_SENSITIVITIES,
  WIDGET_CONTENT_TYPE,
  WIDGET_KIND,
  WIDGET_LIMITS,
  type WidgetContent,
  widgetDataInputSchema,
} from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import { mapWithLimit } from "../../shared/map-with-limit";
import { toValidationIssues } from "../../shared/validation-issues";
import { homeAccess, type WidgetUseCaseDeps } from "./widget-deps";
import type { DeclaredWidget } from "./widget-sources";
import type { StoredWidget } from "./widget-store";
import { declaredWidget } from "./widget-views";

export interface WidgetContentView {
  readonly widgetId: string;
  readonly content: WidgetContent;
}

const UNAVAILABLE: WidgetContent = { type: WIDGET_CONTENT_TYPE.unavailable };
const HIDDEN: WidgetContent = { type: WIDGET_CONTENT_TYPE.hidden };
const [, HIGH_SENSITIVITY] = MINI_APP_SENSITIVITIES;
const FAILED: WidgetContent = { type: WIDGET_CONTENT_TYPE.failed };

function fieldOf(output: unknown, widget: DeclaredWidget): unknown {
  if (widget.field === null) return output;
  const isRecord = typeof output === "object" && output !== null && !Array.isArray(output);
  if (!isRecord || !Object.hasOwn(output, widget.field)) return undefined;
  return Reflect.get(output, widget.field);
}

function isAccessError(error: unknown): boolean {
  return error instanceof NotFoundError || error instanceof ForbiddenError;
}

/** What the member's app and page widgets show, read live and as the member, in one call. */
export function createWidgetDataUseCases(deps: WidgetUseCaseDeps) {
  const { sources, logger } = deps;

  function logFailure(ctx: CallContext, widget: StoredWidget, reason: string, extra: object) {
    logger.error(
      { requestId: ctx.requestId, app: widget.app, widgetKey: widget.widgetKey, reason, ...extra },
      "widget content failed",
    );
  }

  function toContent(
    ctx: CallContext,
    widget: StoredWidget,
    declared: DeclaredWidget,
    output: unknown,
  ): WidgetContent {
    const parsed = widgetDataInputSchema.safeParse({
      shape: declared.shape,
      data: fieldOf(output, declared),
    });
    if (parsed.success) return { type: WIDGET_CONTENT_TYPE.app, value: parsed.data };
    logFailure(ctx, widget, "shape", { issues: toValidationIssues(parsed.error) });
    return FAILED;
  }

  /** Access lost while the call ran reads as unavailable; any other failure is the app's. */
  async function afterFailure(ctx: CallContext, widget: StoredWidget, error: unknown) {
    if (isAccessError(error) && declaredWidget(await sources.reach(ctx), widget) === null) {
      return UNAVAILABLE;
    }
    logFailure(ctx, widget, "operation", { err: error });
    return FAILED;
  }

  async function appContent(
    ctx: CallContext,
    widget: StoredWidget,
    declared: DeclaredWidget,
  ): Promise<WidgetContent> {
    const call = { app: widget.app, operation: declared.operation, input: declared.input };
    try {
      return toContent(ctx, widget, declared, await sources.readOperation(ctx, call));
    } catch (error) {
      return afterFailure(ctx, widget, error);
    }
  }

  /**
   * A sensitive app's widget is read only when the member asked to see it, named in `reveal`;
   * until then its values never leave the host.
   */
  async function readHomeContent(
    ctx: CallContext,
    reveal: ReadonlySet<string> = new Set(),
  ): Promise<readonly WidgetContentView[]> {
    const member = await homeAccess(deps, ctx);
    const layout = await deps.widgets.listLayout(ctx.workspaceId, member.userId);
    const appWidgets = layout.filter((widget) => widget.kind === WIDGET_KIND.appWidget);
    const pages = layout.flatMap(({ id, kind, ref }) =>
      kind === WIDGET_KIND.page && ref !== null ? [{ widgetId: id, pageId: ref }] : [],
    );
    const [reach, excerpts] = await Promise.all([
      sources.reach(ctx),
      sources.pageExcerpts(
        ctx.workspaceId,
        pages.map((page) => page.pageId),
      ),
    ]);
    const apps = await mapWithLimit(appWidgets, WIDGET_LIMITS.dataConcurrency, async (widget) => {
      const found = declaredWidget(reach, widget);
      if (found === null) return { widgetId: widget.id, content: UNAVAILABLE };
      const hidden = found.app.sensitivity === HIGH_SENSITIVITY && !reveal.has(widget.id);
      if (hidden) return { widgetId: widget.id, content: HIDDEN };
      return { widgetId: widget.id, content: await appContent(ctx, widget, found.widget) };
    });
    const pageContents = pages.map(({ widgetId, pageId }) => {
      const excerpt = excerpts.get(pageId);
      const content: WidgetContent =
        excerpt === undefined ? UNAVAILABLE : { type: WIDGET_CONTENT_TYPE.page, excerpt };
      return { widgetId, content };
    });
    return [...apps, ...pageContents];
  }

  return { readHomeContent };
}

export type WidgetDataUseCases = ReturnType<typeof createWidgetDataUseCases>;
