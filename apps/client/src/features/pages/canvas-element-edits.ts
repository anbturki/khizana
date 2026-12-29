import { CANVAS_LIMITS } from "@khizana/shared/host";
import { ELEMENT_STYLE_PROPS, type ElementStyleProp, type ElementStyles } from "./canvas-bridge";
import { sanitizeBoardHtml } from "./canvas-sanitize";

export interface ElementPatch {
  readonly text?: string;
  readonly styles?: Partial<Record<ElementStyleProp, string>>;
}

export const ELEMENT_WRITE_RESULTS = ["written", "missing", "tooLong"] as const;
export type ElementWriteResult = (typeof ELEMENT_WRITE_RESULTS)[number];
export const ELEMENT_WRITE = {
  written: "written",
  missing: "missing",
  tooLong: "tooLong",
} as const satisfies Record<ElementWriteResult, ElementWriteResult>;

export type ElementWrite =
  | { readonly result: typeof ELEMENT_WRITE.written; readonly html: string }
  | { readonly result: typeof ELEMENT_WRITE.missing | typeof ELEMENT_WRITE.tooLong };

// DOMParser builds an inert document: nothing in it loads or runs.
export function parseBody(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<!doctype html><body>${html}`, "text/html").body;
}

function elementAt(body: HTMLElement, path: string): Element | null {
  let element: Element | null = body;
  for (const step of path.split("/")) {
    const index = Number(step.split(":")[1]);
    element = element?.children.item(index) ?? null;
  }
  return element === body ? null : element;
}

/** Cleans markup the editor wrote and checks it still fits a board. */
export function cleanBoardHtml(html: string): ElementWrite {
  const clean = sanitizeBoardHtml(html);
  if (clean.length > CANVAS_LIMITS.boardHtmlChars) return { result: ELEMENT_WRITE.tooLong };
  return { result: ELEMENT_WRITE.written, html: clean };
}

function rewrite(html: string, path: string, change: (element: Element) => void): ElementWrite {
  const body = parseBody(html);
  const element = elementAt(body, path);
  if (element === null) return { result: ELEMENT_WRITE.missing };
  change(element);
  return cleanBoardHtml(body.innerHTML);
}

export function patchElement(html: string, path: string, patch: ElementPatch): ElementWrite {
  return rewrite(html, path, (element) => {
    if (patch.text !== undefined && element.children.length === 0) element.textContent = patch.text;
    if (!(element instanceof HTMLElement) && !(element instanceof SVGElement)) return;
    for (const [prop, value] of Object.entries(patch.styles ?? {})) {
      element.style.setProperty(prop, value.trim());
    }
  });
}

export function removeElement(html: string, path: string): ElementWrite {
  return rewrite(html, path, (element) => element.remove());
}

const NO_STYLES: ElementStyles = {
  "font-size": "",
  "font-weight": "",
  color: "",
  "background-color": "",
  width: "",
  height: "",
  margin: "",
  padding: "",
};

/** The element's own inline styles, empty where it inherits or uses the stylesheet. */
export function inlineStyles(html: string, path: string): ElementStyles {
  const element = elementAt(parseBody(html), path);
  if (!(element instanceof HTMLElement) && !(element instanceof SVGElement)) return NO_STYLES;
  const entries = ELEMENT_STYLE_PROPS.map((prop) => [prop, element.style.getPropertyValue(prop)]);
  return { ...NO_STYLES, ...Object.fromEntries(entries) };
}
