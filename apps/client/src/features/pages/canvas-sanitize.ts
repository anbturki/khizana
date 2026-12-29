import DOMPurify, { type Config } from "dompurify";

// meta stays forbidden: a <meta http-equiv="refresh"> navigated a board frame in the spike.
const BOARD_PURIFY: Config = {
  WHOLE_DOCUMENT: false,
  FORCE_BODY: true,
  FORBID_TAGS: [
    "script",
    "iframe",
    "object",
    "embed",
    "form",
    "meta",
    "link",
    "base",
    "frame",
    "frameset",
    "noscript",
  ],
  ADD_ATTR: ["style", "class"],
};

/** Board markup written back from the editor: no scripts, handlers, frames, forms or clobbering ids. */
export function sanitizeBoardHtml(html: string): string {
  return DOMPurify.sanitize(html, { ...BOARD_PURIFY, RETURN_TRUSTED_TYPE: false });
}
