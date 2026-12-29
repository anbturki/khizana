import { NEW_PAGE_EDIT, OVERLAY_PARAMS, withParam } from "./overlay-url";

export const HOME_PATH = "/";
export const SIGN_IN_PATH = "/sign-in";

// authConfig.redirect.param, restated because @anbase/auth-ui is client-only and
// server components build this link too; routes.test.ts pins the two together.
export const RETURN_PARAM = "next";

export const WORKSPACE_SECTIONS = {
  home: "",
  apps: "apps",
  activity: "activity",
  notifications: "notifications",
  pages: "pages",
} as const;

export type WorkspaceSection = keyof typeof WORKSPACE_SECTIONS;

export function workspacePath(slug: string, section: WorkspaceSection = "home"): string {
  const base = `/${encodeURIComponent(slug)}`;
  const rest = WORKSPACE_SECTIONS[section];
  if (rest === "") return base;
  return `${base}/${rest}`;
}

const APP_ANCHOR_PREFIX = "app-";

/** The id of an app's row on the Apps page. */
export function appAnchorId(app: string): string {
  return `${APP_ANCHOR_PREFIX}${app}`;
}

/** An app's row on the Apps page, where its status and actions live. */
export function appEntryPath(slug: string, app: string): string {
  return `${workspacePath(slug, "apps")}#${encodeURIComponent(appAnchorId(app))}`;
}

/** Whether `pathname` is inside `section`; home matches only itself. */
export function isSectionActive(
  pathname: string,
  slug: string,
  section: WorkspaceSection,
): boolean {
  const target = workspacePath(slug, section);
  if (section === "home") return pathname === target;
  return pathname === target || pathname.startsWith(`${target}/`);
}

/** The sign-in page, returning to `next` afterwards. */
export function signInPath(next?: string): string {
  if (next === undefined || next === HOME_PATH) return SIGN_IN_PATH;
  const params = new URLSearchParams({ [RETURN_PARAM]: next });
  return `${SIGN_IN_PATH}?${params.toString()}`;
}

/** One page of a space's tree, under the workspace's Pages section. */
export function pagePath(slug: string, pageId: string): string {
  return `${workspacePath(slug, "pages")}/${encodeURIComponent(pageId)}`;
}

/** A page just created: opened editable, whatever the member's "Open pages in" choice. */
export function newPagePath(slug: string, pageId: string): string {
  return `${pagePath(slug, pageId)}${withParam("", OVERLAY_PARAMS.editPage, NEW_PAGE_EDIT)}`;
}

const APP_MOUNT = "a";

/** Where a bundled app's own pages live. */
export function appPagePath(slug: string, app: string): string {
  return `/${encodeURIComponent(slug)}/${APP_MOUNT}/${encodeURIComponent(app)}`;
}

const APP_PAGE_PATTERN = new RegExp(`^/[^/]+/${APP_MOUNT}/([^/?#]+)`);

/** The app id when `href` is one of a bundled app's own pages, otherwise null. */
export function appIdOfPath(href: string): string | null {
  const match = APP_PAGE_PATTERN.exec(href);
  if (match === null) return null;
  const [, id] = match;
  if (id === undefined) return null;
  return decodeURIComponent(id);
}
