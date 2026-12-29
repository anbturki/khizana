import type { ManifestWidget } from "@khizana/host-sdk";
import { OPERATION_ACCESS, WIDGET_LIMITS } from "@khizana/shared/host";
import type { CallerApp, CallerAppsReader } from "../../mini-apps/core/caller-apps";
import type { RegisteredMiniApp } from "../../mini-apps/core/catalog-port";
import type { OperationUseCases } from "../../mini-apps/core/operation-use-cases";
import type { PageKindRegistry } from "../../pages/application/page-kinds/page-kind-port";
import { contentText } from "../../pages/application/page-kinds/resolve-kind";
import { UNTITLED_PAGE } from "../../pages/application/page-rules";
import type { PageRepository } from "../../pages/application/page-store";
import type { DeclaredWidget, ReachableApp, WidgetSources } from "../application/widget-sources";

const EMPTY_INPUT = {};
const [READ_ACCESS] = OPERATION_ACCESS;

export interface HostWidgetSourcesDeps {
  readonly callerApps: Pick<CallerAppsReader, "load">;
  readonly operations: Pick<OperationUseCases, "invokeOperation">;
  readonly pages: Pick<PageRepository, "findNodes" | "findPages" | "listLiveSpaces">;
  readonly kinds: PageKindRegistry;
}

/** Null when the named operation is gone, writes, or no longer takes an empty input. */
function declared(miniApp: RegisteredMiniApp, widget: ManifestWidget): DeclaredWidget | null {
  const operation = miniApp.operations.find((candidate) => candidate.spec.id === widget.operation);
  if (operation?.spec.access !== READ_ACCESS) return null;
  const input = operation.spec.input.safeParse(EMPTY_INPUT);
  if (!input.success) return null;
  const { key, title, shape, sizes } = widget;
  return {
    key,
    title,
    shape,
    sizes,
    operation: widget.operation,
    input: input.data,
    field: widget.field ?? null,
  };
}

function toReachable({ miniApp, shown }: CallerApp): ReachableApp {
  const { manifest } = miniApp;
  const widgets = (manifest.widgets ?? []).flatMap((widget) => declared(miniApp, widget) ?? []);
  return {
    app: manifest.id,
    name: manifest.name,
    shown,
    sensitivity: manifest.sensitivity,
    widgets,
  };
}

/** Apps through the registry, pages and spaces through the Pages store, data through operations. */
export function createHostWidgetSources(deps: HostWidgetSourcesDeps): WidgetSources {
  return {
    async reach(ctx) {
      const { apps } = await deps.callerApps.load(ctx);
      const reachable = apps.filter((app) => app.accessible).map(toReachable);
      return { apps: new Map(reachable.map((app) => [app.app, app])) };
    },

    async livePages(workspaceId, ids) {
      const nodes = await deps.pages.findNodes(workspaceId, ids);
      return nodes
        .filter((node) => node.deletedAt === null)
        .map((node) => ({ id: node.id, name: node.title === "" ? UNTITLED_PAGE : node.title }));
    },

    async pageExcerpts(workspaceId, ids) {
      if (ids.length === 0) return new Map();
      const pages = await deps.pages.findPages(workspaceId, ids);
      const live = pages.filter((page) => page.deletedAt === null);
      return new Map(
        live.map((page) => [
          page.id,
          contentText(deps.kinds, page).slice(0, WIDGET_LIMITS.excerptChars),
        ]),
      );
    },

    async liveSpaces(workspaceId) {
      const spaces = await deps.pages.listLiveSpaces(workspaceId);
      return spaces.map((space) => ({ id: space.id, name: space.name }));
    },

    async readOperation(ctx, call) {
      const result = await deps.operations.invokeOperation(ctx, {
        app: call.app,
        operationId: call.operation,
        input: call.input,
      });
      return result.output;
    },
  };
}
