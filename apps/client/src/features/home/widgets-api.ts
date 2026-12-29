import {
  type HomeContent,
  type HomeWidget,
  homeContentSchema,
  homeWidgetSchema,
  type WidgetGallery,
  type WidgetSize,
  type WidgetSource,
  widgetGallerySchema,
} from "@khizana/shared/host";
import { z } from "zod";
import { contractRequest } from "@/lib/contract-fetch";

const layoutSchema = z.object({ data: z.array(homeWidgetSchema) });

export type { HomeContent, HomeWidget, WidgetGallery };
export type HomeLayout = z.output<typeof layoutSchema>;

export interface NewHomeWidget {
  readonly source: WidgetSource;
  readonly size?: WidgetSize;
}

export interface WidgetArrangement {
  readonly position?: number;
  readonly size?: WidgetSize;
}

const REVEAL_PARAM = "reveal";
const REVEAL_SEPARATOR = ",";

function homeUrl(workspaceId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/home-widgets`;
}

function widgetUrl(workspaceId: string, widgetId: string): string {
  return `${homeUrl(workspaceId)}/${encodeURIComponent(widgetId)}`;
}

export const widgetsApi = {
  layout: (workspaceId: string) => contractRequest(layoutSchema, homeUrl(workspaceId)),

  gallery: (workspaceId: string) =>
    contractRequest(widgetGallerySchema, `${homeUrl(workspaceId)}/kinds`),

  content: (workspaceId: string, reveal: readonly string[]) =>
    contractRequest(homeContentSchema, `${homeUrl(workspaceId)}/data`, {
      query: { [REVEAL_PARAM]: reveal.join(REVEAL_SEPARATOR) },
    }),

  add: (workspaceId: string, widgets: readonly NewHomeWidget[]) =>
    contractRequest(layoutSchema, homeUrl(workspaceId), { method: "POST", body: { widgets } }),

  arrange: (workspaceId: string, widgetId: string, arrangement: WidgetArrangement) =>
    contractRequest(layoutSchema, widgetUrl(workspaceId, widgetId), {
      method: "PATCH",
      body: arrangement,
    }),

  remove: (workspaceId: string, widgetId: string) =>
    contractRequest(layoutSchema, widgetUrl(workspaceId, widgetId), { method: "DELETE" }),

  reset: (workspaceId: string) =>
    contractRequest(layoutSchema, homeUrl(workspaceId), { method: "DELETE" }),
};
