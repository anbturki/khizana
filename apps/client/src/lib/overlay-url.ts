export const OVERLAY_PARAMS = {
  addApps: "add-apps",
  search: "search",
  review: "review",
  deleteData: "delete-data",
  options: "options",
  settings: "settings",
  spaceSettings: "space-settings",
  pageHistory: "page-history",
  editPage: "edit",
  readPage: "read",
  pageTree: "page-tree",
  trash: "trash",
  newSpace: "new-space",
  activityEvent: "event",
  customize: "customize",
  addWidget: "add-widget",
  resetHome: "reset-home",
  board: "board",
  boardSource: "source",
  playBoards: "play",
} as const;
export type OverlayParam = (typeof OVERLAY_PARAMS)[keyof typeof OVERLAY_PARAMS];

/** `?edit=new`: the page was just created, so it opens editable with its title taking the caret. */
export const NEW_PAGE_EDIT = "new";

/** A query parameter an overlay or in-place view owns: the host's, or one a bundled app declares. */
export type UrlParam = string;

// Same bounds the api puts on an app id; anything else in the URL is ignored.
const APP_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
// HOST_LIMITS.searchQueryChars
export const SEARCH_TEXT_MAX_CHARS = 256;

/** An app id from the URL, or null when the parameter is absent, empty or not an app id. */
export function readAppParam(search: URLSearchParams, param: UrlParam): string | null {
  const value = search.get(param);
  if (value === null || !APP_ID.test(value)) return null;
  return value;
}

// Page and space ids are v4 uuids the api issues; anything else in the URL is ignored.
const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A record id from the URL, or null when the parameter is absent or not an id. */
export function readIdParam(search: URLSearchParams, param: UrlParam): string | null {
  const value = search.get(param);
  if (value === null || !RECORD_ID.test(value)) return null;
  return value;
}

/** A value matching `pattern` from the URL, or null when the parameter is absent or does not. */
export function readPatternParam(
  search: URLSearchParams,
  param: UrlParam,
  pattern: RegExp,
): string | null {
  const value = search.get(param);
  if (value === null || !pattern.test(value)) return null;
  return value;
}

/** Whether the overlay's parameter is present at all, with or without a value. */
export function isOverlayOpen(search: URLSearchParams, param: UrlParam): boolean {
  return search.has(param);
}

/** Free text from the URL, cut to the longest query the api accepts; null when absent. */
export function readTextParam(search: URLSearchParams, param: UrlParam): string | null {
  const value = search.get(param);
  if (value === null) return null;
  return value.slice(0, SEARCH_TEXT_MAX_CHARS);
}

function toQuery(params: URLSearchParams): string {
  const query = params.toString();
  if (query === "") return "";
  return `?${query}`;
}

/** The query string with `param` set, every other parameter kept as it was. */
export function withParam(current: string, param: UrlParam, value: string): string {
  const params = new URLSearchParams(current);
  params.set(param, value);
  return toQuery(params);
}

/** The query string without `param`, every other parameter kept as it was. */
export function withoutParam(current: string, param: UrlParam): string {
  const params = new URLSearchParams(current);
  params.delete(param);
  return toQuery(params);
}

/** Closes one overlay and opens another in a single URL change. */
export function swapParam(current: string, from: UrlParam, to: UrlParam, value: string): string {
  return withParam(withoutParam(current, from), to, value);
}
