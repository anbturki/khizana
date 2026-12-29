import { bodyFieldOf, PAGE_BODY_FIELD } from "@khizana/shared/host";
import type { PageWithEmbeds } from "../application/embed-use-cases";
import type { PageTreeItem, PageView, SpaceView } from "../application/page-deps";
import type { PageMarkdownView } from "../application/page-markdown-use-cases";
import type { VersionInfo } from "../application/page-store";

export const BASE = "/api/workspaces/:workspaceId";

export function treeItemWire(item: PageTreeItem) {
  return {
    ...item,
    archivedAt: item.archivedAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

/** A doc page carries its body in `doc`; a page of any other kind in `content`. */
export function pageWire(view: PageView) {
  const wire = { ...view, ...treeItemWire(view) };
  if (bodyFieldOf(view.kind) === PAGE_BODY_FIELD.doc) return wire;
  const { doc: content, ...rest } = wire;
  return { ...rest, content };
}

/** A doc with embeds adds what each shows; any other page reads exactly as `pageWire`. */
export function pageWithEmbedsWire({ page, embeds }: PageWithEmbeds) {
  const wire = pageWire(page);
  if (embeds.length === 0) return wire;
  return { ...wire, embeds };
}

export function spaceWire(view: SpaceView) {
  return {
    ...view,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
  };
}

export function versionWire(version: VersionInfo) {
  return { ...version, createdAt: version.createdAt.toISOString() };
}

export function markdownWire(view: PageMarkdownView) {
  return { page: pageWire(view.page), ...view.projection };
}
