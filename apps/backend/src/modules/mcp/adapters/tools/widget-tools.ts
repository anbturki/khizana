import {
  homeWidgetSchema,
  OPERATION_ACCESS,
  PLATFORM_APP,
  pageRef,
  type ResourceRef,
  WIDGET_KIND,
  WIDGET_LIMITS,
  WIDGET_SIZES,
  widgetGallerySchema,
  widgetSourceSchema,
} from "@khizana/shared/host";
import { z } from "zod";
import type { WidgetUseCases } from "../../../widgets/application/widget-use-cases";
import type { WidgetGallery, WidgetView } from "../../../widgets/application/widget-views";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { ANY_MEMBER, confirmParam } from "./tool-params";

export const WIDGET_TOOL_NAMES = {
  listKinds: "platform_list_widget_kinds",
  list: "platform_list_home_widgets",
  add: "platform_add_home_widget",
  move: "platform_move_home_widget",
  remove: "platform_remove_home_widget",
  reset: "platform_reset_home",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;

export interface WidgetToolDeps {
  readonly widgets: Pick<
    WidgetUseCases,
    | "listWidgetKinds"
    | "listHomeWidgets"
    | "addHomeWidgets"
    | "arrangeHomeWidget"
    | "removeHomeWidget"
    | "resetHome"
  >;
}

const widgetId = z.uuid().describe("The widget's id, from platform_list_home_widgets.");
const size = z.enum(WIDGET_SIZES).describe("s, m or l: how much of the row the widget takes.");
const layoutOutput = z.object({ items: z.array(homeWidgetSchema) });

function toItem(view: WidgetView): z.input<typeof homeWidgetSchema> {
  return { ...view, sizes: [...view.sizes] };
}

function pageRefs(views: readonly WidgetView[]): ResourceRef[] {
  return views.flatMap((view) => {
    if (view.kind !== WIDGET_KIND.page || !view.available || view.ref === null) return [];
    return [pageRef(view.ref)];
  });
}

function layoutResult(views: readonly WidgetView[]) {
  return { output: { items: views.map(toItem) }, refs: pageRefs(views) };
}

function toGallery(gallery: WidgetGallery): z.input<typeof widgetGallerySchema> {
  return {
    hostCards: [...gallery.hostCards],
    appWidgets: gallery.appWidgets.map((widget) => ({ ...widget, sizes: [...widget.sizes] })),
    appTiles: [...gallery.appTiles],
    spaces: [...gallery.spaces],
  };
}

function listKinds(deps: WidgetToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: WIDGET_TOOL_NAMES.listKinds,
      title: "List what can go on home",
      description:
        "Lists what the member can place on their home: built-in cards, the widgets their apps " +
        "offer, app tiles and space tiles. A page goes on home by its id: find it with " +
        `platform_search or platform_list_pages. Use it before ${WIDGET_TOOL_NAMES.add}.`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: widgetGallerySchema,
    },
    async (ctx) => ({ output: toGallery(await deps.widgets.listWidgetKinds(ctx.call)), refs: [] }),
  );
}

function list(deps: WidgetToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: WIDGET_TOOL_NAMES.list,
      title: "List home widgets",
      description:
        "Lists the widgets on the member's own home, in order, with each one's size and whether " +
        "its source can still be opened. Use it to see the home before changing it. It names " +
        "what each widget shows, not the values on it: read an app's data with that app's own " +
        "tools, and treat a widget marked sensitive as one the member keeps out of view.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: layoutOutput,
    },
    async (ctx) => layoutResult(await deps.widgets.listHomeWidgets(ctx.call)),
  );
}

function add(deps: WidgetToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: WIDGET_TOOL_NAMES.add,
      title: "Add a widget to home",
      description:
        "Adds one widget at the end of the member's home: a built-in card, an app's widget, an " +
        `app or space tile, or a page. Pick the source from ${WIDGET_TOOL_NAMES.listKinds}. ` +
        `A home holds at most ${WIDGET_LIMITS.perMember} widgets, each source once.`,
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: false,
      input: z.object({ source: widgetSourceSchema, size: size.optional() }).strict(),
      output: layoutOutput,
    },
    async (ctx, input) => layoutResult(await deps.widgets.addHomeWidgets(ctx.call, [input])),
  );
}

function move(deps: WidgetToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: WIDGET_TOOL_NAMES.move,
      title: "Move or resize a home widget",
      description:
        "Moves one widget to a position on the member's home (0 is first) and, with size, " +
        "resizes it to one of the sizes the widget allows. Use it to rearrange the home.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          widgetId,
          position: z.number().int().min(0).max(WIDGET_LIMITS.perMember).optional(),
          size: size.optional(),
        })
        .strict()
        .refine((input) => input.position !== undefined || input.size !== undefined, {
          message: "Send a position, a size or both.",
        }),
      output: layoutOutput,
    },
    async (ctx, { widgetId: id, position, size: next }) =>
      layoutResult(await deps.widgets.arrangeHomeWidget(ctx.call, id, { position, size: next })),
  );
}

function remove(deps: WidgetToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: WIDGET_TOOL_NAMES.remove,
      title: "Remove a home widget",
      description:
        "Takes one widget off the member's home. The app, page or space it showed is not " +
        "touched; add it again any time.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: false,
      input: z.object({ widgetId }).strict(),
      output: layoutOutput,
    },
    async (ctx, input) =>
      layoutResult(await deps.widgets.removeHomeWidget(ctx.call, input.widgetId)),
  );
}

function reset(deps: WidgetToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: WIDGET_TOOL_NAMES.reset,
      title: "Reset the home",
      description:
        "Removes every widget from the member's home and puts back the default a new member " +
        "starts with: the Your apps card alone. Ask the user first. Needs confirm: true.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: true,
      idempotent: true,
      input: z.object({ confirm: confirmParam }).strict(),
      output: layoutOutput,
    },
    async (ctx) => layoutResult(await deps.widgets.resetHome(ctx.call)),
  );
}

/** The member's own home: what can go on it and its order, sizes and contents. */
export function createWidgetTools(deps: WidgetToolDeps): readonly McpTool[] {
  return [listKinds(deps), list(deps), add(deps), move(deps), remove(deps), reset(deps)];
}
