import {
  bodyFieldOf,
  type CanvasContent,
  PAGE_BODY_FIELDS,
  PAGE_KIND,
  PAGE_KINDS,
  type PageDoc,
  type PageKind,
} from "@khizana/shared/host";
import { noBoards } from "../canvas-rules";
import { kindMismatch, kindUnavailable, wrongBodyField } from "../page-rules";
import type { KindContent, PageKindAdapter, PageKindRegistry } from "./page-kind-port";

interface KindedBody {
  readonly kind: PageKind;
  readonly doc: KindContent;
}

/** A write's body: `doc` for a doc page, `content` for every other kind. */
export interface BodyInput {
  readonly doc?: PageDoc;
  readonly content?: unknown;
}

/** The one place a page's kind picks its adapter. */
export function kindAdapter(registry: PageKindRegistry, kind: PageKind): PageKindAdapter {
  const adapter = registry[kind];
  if (adapter === null) throw kindUnavailable(kind);
  return adapter;
}

/** Only a doc page has a markdown form; every markdown read and edit goes through this. */
export function hasMarkdownForm(kind: PageKind): boolean {
  return kind === PAGE_KIND.doc;
}

function isPageDoc(content: KindContent): content is PageDoc {
  return "type" in content;
}

/** The block document of a doc page; null for a page of any other kind. */
export function docOf(page: KindedBody): PageDoc | null {
  if (!hasMarkdownForm(page.kind) || !isPageDoc(page.doc)) return null;
  return page.doc;
}

/** The block document of a doc page; any other kind is refused. */
export function requireDoc(page: KindedBody): PageDoc {
  const doc = docOf(page);
  if (doc === null) throw kindMismatch(page.kind);
  return doc;
}

function isCanvasContent(content: KindContent): content is CanvasContent {
  return "boards" in content;
}

/** The boards of a canvas page; null for a page of any other kind. */
export function boardsOf(page: KindedBody): CanvasContent | null {
  return isCanvasContent(page.doc) ? page.doc : null;
}

/** The boards of a canvas page; any other kind is refused. */
export function requireBoards(page: KindedBody): CanvasContent {
  const boards = boardsOf(page);
  if (boards === null) throw noBoards(page.kind);
  return boards;
}

/** The body a write sent in the field its kind takes; a body in the other field is refused. */
export function sentBody(kind: PageKind, input: BodyInput): unknown {
  const expected = bodyFieldOf(kind);
  const wrong = PAGE_BODY_FIELDS.find((field) => field !== expected && input[field] !== undefined);
  if (wrong !== undefined) throw wrongBodyField(kind, wrong);
  return input[expected];
}

export function contentText(registry: PageKindRegistry, page: KindedBody): string {
  return kindAdapter(registry, page.kind).extractText(page.doc);
}

/** The largest body any available kind stores, which bounds a request before it is parsed. */
export function largestBody(registry: PageKindRegistry): number {
  const sizes = PAGE_KINDS.map((kind) => registry[kind]?.maxBytes ?? 0);
  return Math.max(...sizes);
}
