import {
  MINI_APP_ACCENTS,
  OPERATION_ACCESS,
  PAGE_LIMITS,
  PLATFORM_APP,
  pageRef,
} from "@khizana/shared/host";
import { z } from "zod";
import type { SpaceView } from "../../../pages/application/page-deps";
import type { SpaceUseCases } from "../../../pages/application/space-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { PAGE_TOOL_NAMES } from "./page-tool-names";
import { uuidParam } from "./page-tool-shapes";
import { confirmParam } from "./tool-params";

const [READ, WRITE] = OPERATION_ACCESS;

export interface PageSpaceToolDeps {
  readonly spaces: Pick<SpaceUseCases, "listSpaces" | "createSpace" | "deleteSpace">;
}

const spaceItem = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string().nullable(),
  accent: z.enum(MINI_APP_ACCENTS),
  rootPageId: z.string(),
  landingPageId: z.string().nullable(),
});

function toSpace(view: SpaceView) {
  const { id: spaceId, name, icon, accent, rootPageId, landingPageId } = view;
  return { id: spaceId, name, icon, accent, rootPageId, landingPageId };
}

function listSpaces(deps: PageSpaceToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.listSpaces,
      title: "List spaces",
      description:
        "Lists the workspace's spaces: each is a tree of pages with a root page. Use it to find " +
        "where notes, docs or plans live before reading or adding pages.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({ items: z.array(spaceItem) }),
    },
    async (ctx) => ({
      output: { items: (await deps.spaces.listSpaces(ctx.call)).map(toSpace) },
      refs: [],
    }),
  );
}

function createSpace(deps: PageSpaceToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.createSpace,
      title: "Create a space",
      description:
        "Creates a space with one empty root page. Use it when the user wants a new place for a " +
        "kind of notes or documents; add pages under its root page with platform_create_page.",
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: z
        .object({
          name: z.string().min(1).max(PAGE_LIMITS.spaceNameChars),
          icon: z.emoji("One emoji.").max(PAGE_LIMITS.iconChars).describe("One emoji.").optional(),
          accent: z.enum(MINI_APP_ACCENTS).optional(),
        })
        .strict(),
      output: spaceItem,
    },
    async (ctx, input) => {
      const space = await deps.spaces.createSpace(ctx.call, input);
      return { output: toSpace(space), refs: [pageRef(space.rootPageId)] };
    },
  );
}

function deleteSpace(deps: PageSpaceToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.deleteSpace,
      title: "Move a space to the trash",
      description:
        "Moves a space and every page in it to the trash. Ask the user first. Nothing is " +
        "erased: platform_restore_page on the space's rootPageId brings the space back.",
      access: WRITE,
      destructive: true,
      idempotent: true,
      input: z.object({ spaceId: uuidParam, confirm: confirmParam }).strict(),
      output: spaceItem,
    },
    async (ctx, { spaceId }) => {
      const space = await deps.spaces.deleteSpace(ctx.call, spaceId);
      return { output: toSpace(space), refs: [pageRef(space.rootPageId)] };
    },
  );
}

export function createPageSpaceTools(deps: PageSpaceToolDeps): readonly McpTool[] {
  return [listSpaces(deps), createSpace(deps), deleteSpace(deps)];
}
