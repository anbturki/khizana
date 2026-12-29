import { z } from "zod";
import type { BlockType } from "./blocks";

export const PAGE_LIMITS = {
  docMaxBytes: 524_288,
  pagesPerWorkspace: 5_000,
  versionsPerPage: 50,
  /** Saves by the same member closer together than this fold into one version. */
  versionDebounceMs: 300_000,
  titleChars: 200,
  markdownChars: 262_144,
  editsPerCall: 50,
  noteChars: 4_000,
  // Matches HOST_LIMITS.filesPerRecord: a page is one record of the host file service.
  filesPerPage: 100,
  trashListMax: 200,
  iconChars: 32,
  spaceNameChars: 100,
  embedsPerPage: 20,
  tableRows: 100,
  tableColumns: 20,
  tableCellChars: 1_000,
  captionChars: 500,
} as const;

/** Bounds on what one read of a page hands back, so a reply never grows with the page. */
export const PAGE_READ_LIMITS = {
  maxChars: 4_000,
  previewChars: 600,
  searchMaxHits: 10,
  snippetChars: 200,
  outlineMaxLevel: 3,
  outlineMaxItems: 100,
  sectionsIndexed: 500,
  sectionRefChars: 300,
  headingSlugChars: 40,
  listDefaultDepth: 1,
  listMaxDepth: 10,
  listPageSize: 100,
  /** The most of a doc section one resolved embed carries. */
  embedChars: 20_000,
} as const;

/** What a page reply adds to the outline: a short markdown preview, the blocks, or the markdown. */
export const PAGE_INCLUDES = ["outline", "blocks", "full"] as const;
export type PageInclude = (typeof PAGE_INCLUDES)[number];

/** What a page holds; each kind has its own content shape. A page's kind never changes. */
export const PAGE_KINDS = ["doc", "canvas"] as const;
export type PageKind = (typeof PAGE_KINDS)[number];
export const PAGE_KIND = {
  doc: "doc",
  canvas: "canvas",
} as const satisfies Record<PageKind, PageKind>;
export const DEFAULT_PAGE_KIND = PAGE_KIND.doc;

/** Bounds on one batch of pages created from markdown files. */
export const PAGE_BATCH_LIMITS = {
  itemsPerCall: 50,
  pathChars: 1_000,
  pathSegments: 10,
  importFileMaxBytes: 1_048_576,
} as const;

/** What a batch does with an item whose path names a page that already exists. */
export const PAGE_CONFLICT_MODES = ["skip", "update", "fail"] as const;
export type PageConflictMode = (typeof PAGE_CONFLICT_MODES)[number];

export const PAGE_BATCH_OUTCOMES = ["created", "updated", "skipped", "failed"] as const;
export type PageBatchOutcome = (typeof PAGE_BATCH_OUTCOMES)[number];

/** File kinds platform_import_page_files reads, each with the file name endings it takes. */
export const PAGE_IMPORT_KINDS = ["md"] as const;
export type PageImportKind = (typeof PAGE_IMPORT_KINDS)[number];
export const PAGE_IMPORT_EXTENSIONS = {
  md: [".md", ".markdown"],
} as const satisfies Record<PageImportKind, readonly string[]>;
export const PAGE_IMPORT_ENDINGS: readonly string[] = Object.values(PAGE_IMPORT_EXTENSIONS).flat();

export const PAGE_ERROR_CODES = {
  versionConflict: "pages.version_conflict",
  tooLarge: "pages.too_large",
  quotaExceeded: "pages.quota_exceeded",
  invalidMove: "pages.invalid_move",
  parentArchived: "pages.parent_archived",
  archived: "pages.archived",
  markdownWouldLose: "pages.markdown_would_lose",
  noSpace: "pages.no_space",
  tooManyFiles: "pages.too_many_files",
  unknownSection: "pages.unknown_section",
  ambiguousSection: "pages.ambiguous_section",
  pathExists: "pages.path_exists",
  unsupportedImport: "pages.unsupported_import",
  kindUnavailable: "pages.kind_unavailable",
  kindMismatch: "pages.kind_mismatch",
  unknownBoard: "pages.unknown_board",
  lastBoard: "pages.last_board",
  findNotFound: "pages.find_not_found",
  findAmbiguous: "pages.find_ambiguous",
  embedTargetUnknown: "pages.embed_target_unknown",
  embedTargetGone: "pages.embed_target_gone",
  embedVersionGone: "pages.embed_version_gone",
} as const;
export type PageErrorCode = (typeof PAGE_ERROR_CODES)[keyof typeof PAGE_ERROR_CODES];

export const PAGE_DOC_TYPE = "doc";
export const BLOCK_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const blockAttrs = z.looseObject({ id: z.string().regex(BLOCK_ID_PATTERN) });
export const pageBlockSchema = z.looseObject({ type: z.string().min(1), attrs: blockAttrs });

/** Image and file blocks name the host file they show by this attribute. */
export const FILE_ID_ATTR = "fileId";
export const FILE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const FILE_LINK_ATTRS = { image: "src", file: "href" } as const satisfies Partial<
  Record<BlockType, string>
>;
type FileNodeType = keyof typeof FILE_LINK_ATTRS;
const FILES_PATH_ROOT = "files";
const FILES_PATH_SEGMENTS = 4;
/** Deeper nesting than this is refused, so walking a body can never run away. */
export const MAX_DOC_DEPTH = 64;

const nodeShape = z.object({
  type: z.string().optional(),
  attrs: z.record(z.string(), z.unknown()).optional(),
  content: z.array(z.unknown()).optional(),
});

interface Inspection {
  readonly ids: string[];
  readonly problems: string[];
}

function isFileNodeType(type: string): type is FileNodeType {
  return Object.hasOwn(FILE_LINK_ATTRS, type);
}

/** Only the host's own published path for this very file: `/files/<workspace>/<fileId>`. */
function isOwnFilePath(value: string, fileId: string): boolean {
  const segments = value.split("/");
  const [leading, root, workspace, last] = segments;
  const shaped = segments.length === FILES_PATH_SEGMENTS && leading === "";
  return shaped && root === FILES_PATH_ROOT && workspace !== "" && last === fileId;
}

function fileProblem(type: FileNodeType, attrs: Record<string, unknown>): string | null {
  const fileId = attrs[FILE_ID_ATTR];
  if (typeof fileId !== "string" || !FILE_ID_PATTERN.test(fileId)) {
    return `A ${type} block needs the id of a stored file.`;
  }
  const link = attrs[FILE_LINK_ATTRS[type]];
  if (link === undefined || link === null) return null;
  if (typeof link === "string" && isOwnFilePath(link, fileId)) return null;
  return `A ${type} block may only link to its own stored file.`;
}

function inspect(node: unknown, depth: number, found: Inspection): void {
  if (depth > MAX_DOC_DEPTH) {
    found.problems.push(`A page body may nest at most ${MAX_DOC_DEPTH} levels.`);
    return;
  }
  const parsed = nodeShape.safeParse(node);
  if (!parsed.success) return;
  const { type, attrs, content } = parsed.data;
  const id = attrs?.id;
  if (typeof id === "string") found.ids.push(id);
  if (type !== undefined && isFileNodeType(type)) {
    const problem = fileProblem(type, attrs ?? {});
    if (problem !== null) found.problems.push(problem);
  }
  for (const child of content ?? []) inspect(child, depth + 1, found);
}

/**
 * Editor JSON: every top-level block carries a stable id, no id appears twice, nesting is
 * bounded, and image and file blocks point only at their own stored file.
 */
export const pageDocSchema = z
  .object({ type: z.literal(PAGE_DOC_TYPE), content: z.array(pageBlockSchema) })
  .superRefine((doc, ctx) => {
    const found: Inspection = { ids: [], problems: [] };
    inspect(doc, 0, found);
    const seen = new Set<string>();
    for (const id of found.ids) {
      if (seen.has(id)) found.problems.push(`Block id ${id} is used twice.`);
      seen.add(id);
    }
    for (const message of new Set(found.problems)) {
      ctx.addIssue({ code: "custom", path: ["content"], message });
    }
  });
/** A stored body read back without the write-time checks, so an older body still opens. */
export const storedPageDocSchema = z.object({
  type: z.literal(PAGE_DOC_TYPE),
  content: z.array(pageBlockSchema),
});
export type PageDoc = z.infer<typeof pageDocSchema>;
export type PageBlock = z.infer<typeof pageBlockSchema>;

export function emptyPageDoc(): PageDoc {
  return { type: PAGE_DOC_TYPE, content: [] };
}
