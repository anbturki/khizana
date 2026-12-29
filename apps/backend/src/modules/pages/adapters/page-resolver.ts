import type { ReferenceCard, ResolveResult } from "@khizana/host-sdk";
import { PAGE_RESOURCE_KIND, PLATFORM_APP, RESOLVE_ACCESS } from "@khizana/shared/host";
import type { HostedResources } from "../../references/core/hosted-resources";
import { isPageId, UNTITLED_PAGE } from "../application/page-rules";
import type { PageNode, PageRepository } from "../application/page-store";

const PAGE_KIND_LABEL = "Page";
const RENDER_MODES = ["link", "inline", "card"] as const;

function card(node: PageNode): ReferenceCard {
  return {
    title: node.title === "" ? UNTITLED_PAGE : node.title,
    href: `/pages/${encodeURIComponent(node.id)}`,
    updatedAt: node.updatedAt.toISOString(),
  };
}

/**
 * Pages as host resources: any member of the workspace may open a live page; one in the trash
 * or of another workspace is not found.
 */
export function pageResources(pages: Pick<PageRepository, "findNodes">): HostedResources {
  return {
    app: PLATFORM_APP,
    resourceKinds: [
      {
        kind: PAGE_RESOURCE_KIND,
        label: PAGE_KIND_LABEL,
        renderModes: RENDER_MODES,
        pathPatterns: [],
        searchable: true,
      },
    ],
    resolver: {
      async resolve(ctx, refs): Promise<readonly ResolveResult[]> {
        const ids = refs
          .filter((ref) => ref.kind === PAGE_RESOURCE_KIND && isPageId(ref.id))
          .map((ref) => ref.id);
        const nodes = await pages.findNodes(ctx.workspaceId, ids);
        const live = new Map(
          nodes.filter((node) => node.deletedAt === null).map((node) => [node.id, node]),
        );
        return refs.map((ref) => {
          const node = ref.kind === PAGE_RESOURCE_KIND ? live.get(ref.id) : undefined;
          if (node === undefined) return { ref, access: RESOLVE_ACCESS.notFound };
          return { ref, access: RESOLVE_ACCESS.granted, card: card(node) };
        });
      },
    },
  };
}
