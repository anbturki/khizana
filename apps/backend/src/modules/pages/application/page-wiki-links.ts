import { formatRef, pageRef } from "@khizana/shared/host";

// GitHub wiki order: `[[Page]]`, or `[[Link text|Page]]` with the text first.
const WIKI_LINK = /\[\[([^[\]|\n]+)(?:\|([^[\]\n]+))?\]\]/g;
const FENCE = /^\s*(```|~~~)/;
const LINE_BREAK = /\r?\n/;
const NEWLINE = "\n";

export type PageNameResolver = (name: string) => string | null;

interface WikiLink {
  readonly label: string;
  readonly target: string;
}

function wikiLink(first: string, second: string | undefined): WikiLink {
  if (second === undefined) return { label: first.trim(), target: first.trim() };
  return { label: first.trim(), target: second.trim() };
}

/** Skips lines inside fenced code, so a `[[` in a code sample stays as written. */
function forEachProseLine(markdown: string, each: (line: string) => void): void {
  let fenced = false;
  for (const line of markdown.split(LINE_BREAK)) {
    if (FENCE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (!fenced) each(line);
  }
}

function mapProse(markdown: string, map: (line: string) => string): string {
  let fenced = false;
  return markdown
    .split(LINE_BREAK)
    .map((line) => {
      if (FENCE.test(line)) {
        fenced = !fenced;
        return line;
      }
      return fenced ? line : map(line);
    })
    .join(NEWLINE);
}

export function wikiLinkTargets(markdown: string): string[] {
  const targets: string[] = [];
  forEachProseLine(markdown, (line) => {
    for (const match of line.matchAll(WIKI_LINK)) {
      targets.push(wikiLink(match[1] ?? "", match[2]).target);
    }
  });
  return targets;
}

/** `[[Page]]` becomes a mention of the page it names, or its plain text when none is found. */
export function linkWikiPages(markdown: string, resolve: PageNameResolver): string {
  return mapProse(markdown, (line) =>
    line.replace(WIKI_LINK, (_whole, first: string, second: string | undefined) => {
      const link = wikiLink(first, second);
      const pageId = resolve(link.target);
      if (pageId === null) return link.label;
      return `[${link.label}](${formatRef(pageRef(pageId))})`;
    }),
  );
}
