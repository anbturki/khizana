import { PAGE_BATCH_LIMITS, PAGE_IMPORT_EXTENSIONS } from "@khizana/shared/host";
import { invalid } from "./page-rules";
import { withoutClosingMarks } from "./page-sections";

const PATH_FIELD = "path";
const PATH_SEPARATOR = "/";
const BACKSLASH = /\\/g;
const CURRENT_DIR = ".";
const PARENT_DIR = "..";
const LINE_BREAK = /\r?\n/;
const NEWLINE = "\n";
const TOP_HEADING = /^#[ \t]+(.*)$/;
const NAME_SEPARATORS = /[-_\s]+/g;
const SPACE = " ";
const MARKDOWN_ENDINGS: readonly string[] = PAGE_IMPORT_EXTENSIONS.md;

export interface BatchPath {
  /** Normalised, `/`-separated, as the reply names it. */
  readonly path: string;
  readonly folders: readonly string[];
  /** The last segment without its markdown ending. */
  readonly stem: string;
}

export interface TitledBody {
  readonly title: string;
  readonly markdown: string;
}

function withoutEnding(segment: string): string {
  const lower = segment.toLowerCase();
  const ending = MARKDOWN_ENDINGS.find((candidate) => lower.endsWith(candidate));
  return ending === undefined ? segment : segment.slice(0, -ending.length).trim();
}

/** `guides/setup.md` names the page `setup` under a page `guides`; `..` is refused. */
export function parseBatchPath(raw: string): BatchPath {
  const segments = raw
    .replace(BACKSLASH, PATH_SEPARATOR)
    .split(PATH_SEPARATOR)
    .map((segment) => segment.trim())
    .filter((segment) => segment !== "" && segment !== CURRENT_DIR);
  if (segments.includes(PARENT_DIR)) throw invalid(PATH_FIELD, "A path may not climb with '..'.");
  if (segments.length > PAGE_BATCH_LIMITS.pathSegments) {
    throw invalid(PATH_FIELD, `A path has at most ${PAGE_BATCH_LIMITS.pathSegments} segments.`);
  }
  const last = segments.at(-1);
  const stem = last === undefined ? "" : withoutEnding(last);
  if (stem === "") throw invalid(PATH_FIELD, "A path names a file, such as guides/setup.md.");
  return { path: joinPath(segments), folders: segments.slice(0, -1), stem };
}

export function joinPath(segments: readonly string[]): string {
  return segments.join(PATH_SEPARATOR);
}

/** An explicit title wins; else a leading `# Heading` becomes the title and leaves the body. */
export function titledBody(markdown: string, stem: string, title?: string): TitledBody {
  if (title !== undefined) return { title, markdown };
  const lines = markdown.split(LINE_BREAK);
  const first = lines.findIndex((line) => line.trim() !== "");
  const heading = first === -1 ? null : TOP_HEADING.exec(lines[first] ?? "");
  const raw = heading?.[1];
  const text = raw === undefined ? "" : withoutClosingMarks(raw);
  if (text === "") return { title: stem, markdown };
  return {
    title: text,
    markdown: lines
      .slice(first + 1)
      .join(NEWLINE)
      .trimStart(),
  };
}

/** GitHub wiki style: `Getting-Started`, `getting started` and `Getting Started` are one name. */
export function nameKey(name: string): string {
  return name.replace(NAME_SEPARATORS, SPACE).trim().toLowerCase();
}
