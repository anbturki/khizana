import { PAGE_LIMITS } from "@khizana/shared/host";
import { z } from "zod";
import type { CallContext } from "../../shared/call-context";
import type { PageTreeItem } from "./page-deps";
import { hasMarkdownForm } from "./page-kinds/resolve-kind";
import type { PageUseCases } from "./page-use-cases";
import type { SpaceUseCases } from "./space-use-cases";

export const PAGES_MARKDOWN_TRANSFER = "pages_markdown";

export const markdownItemSchema = z
  .object({
    space: z.string().trim().min(1).max(PAGE_LIMITS.spaceNameChars),
    path: z.array(z.string().max(PAGE_LIMITS.titleChars)).max(PAGE_LIMITS.pagesPerWorkspace),
    title: z.string().max(PAGE_LIMITS.titleChars),
    markdown: z.string().max(PAGE_LIMITS.markdownChars),
  })
  .strict();
export type MarkdownItem = z.output<typeof markdownItemSchema>;
export const markdownImportSchema = z.object({ items: z.array(markdownItemSchema) }).strict();

export interface PageTransferDeps {
  readonly pages: Pick<PageUseCases, "listPages" | "getPageMarkdown" | "createPageFromMarkdown">;
  readonly spaces: Pick<SpaceUseCases, "listSpaces" | "createSpace">;
}

function pathOf(items: readonly PageTreeItem[], page: PageTreeItem): string[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const titles: string[] = [];
  let parentId = page.parentId;
  while (parentId !== null && titles.length < items.length) {
    const parent = byId.get(parentId);
    if (parent === undefined) break;
    titles.unshift(parent.title);
    parentId = parent.parentId;
  }
  return titles;
}

/**
 * Pages in and out as markdown, one item per page. Export names each page's space and the titles
 * above it, and leaves out pages of a kind with no markdown form; import adds every item as a new page under its space's root page, making the space
 * when no space has that name.
 */
export function createPageTransfer(deps: PageTransferDeps) {
  async function exportMarkdown(ctx: CallContext): Promise<{ items: MarkdownItem[] }> {
    const items: MarkdownItem[] = [];
    for (const space of await deps.spaces.listSpaces(ctx)) {
      const tree = await deps.pages.listPages(ctx, space.id);
      for (const page of tree.filter((item) => hasMarkdownForm(item.kind))) {
        const view = await deps.pages.getPageMarkdown(ctx, page.id);
        items.push({
          space: space.name,
          path: pathOf(tree, page),
          title: page.title,
          markdown: view.projection.markdown,
        });
      }
    }
    return { items };
  }

  async function importMarkdown(
    ctx: CallContext,
    input: { readonly items: readonly MarkdownItem[] },
  ): Promise<{ created: number; updated: number; unchanged: number }> {
    const rootOf = new Map(
      (await deps.spaces.listSpaces(ctx)).map((space) => [space.name, space.rootPageId]),
    );
    for (const item of input.items) {
      const known = rootOf.get(item.space);
      const rootPageId =
        known ?? (await deps.spaces.createSpace(ctx, { name: item.space })).rootPageId;
      rootOf.set(item.space, rootPageId);
      await deps.pages.createPageFromMarkdown(ctx, {
        parentId: rootPageId,
        title: item.title,
        markdown: item.markdown,
      });
    }
    return { created: input.items.length, updated: 0, unchanged: 0 };
  }

  return { exportMarkdown, importMarkdown };
}

export type PageTransfer = ReturnType<typeof createPageTransfer>;
