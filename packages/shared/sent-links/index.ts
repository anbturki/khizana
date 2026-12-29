// Paths sent out of the product: emailed links, OAuth redirect URIs and webhook URLs.
// A published path is permanent once sent. Never edit one: add a new entry
// and keep serving the old path for as long as its links can still arrive.
// Each published prefix (/auth, /files, /notifications, /telegram) needs a client catch-all that forwards it.
// An internal of null is a page the web app renders itself: errorPage is
// apps/client/src/app/auth/error/page.tsx, so moving its published path means moving that file.
// invitation is apps/client/src/app/auth/invitation/page.tsx, likewise.
export const SENT_LINKS = {
  magicLinkVerify: {
    published: "/auth/sign-in-link",
    internal: "/api/auth/magic-link/verify",
  },
  oauthCallback: {
    published: "/auth/callback/:provider",
    internal: "/api/auth/callback/:provider",
  },
  errorPage: {
    published: "/auth/error",
    internal: null,
  },
  invitation: {
    published: "/auth/invitation",
    internal: null,
    query: "id",
  },
  fileContent: {
    published: "/files/:workspaceId/:fileId",
    internal: "/api/workspaces/:workspaceId/files/:fileId/content",
  },
  notifyUnsubscribe: {
    published: "/notifications/unsubscribe",
    internal: "/api/notifications/unsubscribe",
  },
  // Registered with Telegram by setWebhook; changing it means registering the new URL there.
  telegramWebhook: {
    published: "/telegram/webhook",
    internal: "/api/telegram/webhook",
  },
} as const;

export type SentLinkKey = keyof typeof SENT_LINKS;

interface SentLink {
  readonly published: string;
  readonly internal: string | null;
}

interface ForwardedLink extends SentLink {
  readonly internal: string;
}

const links: Readonly<Record<string, SentLink>> = SENT_LINKS;

const forwarded = Object.values(links).filter(
  (link): link is ForwardedLink => link.internal !== null,
);

const PARAM_PREFIX = ":";

function sentLink(key: string): SentLink {
  const link = Object.hasOwn(links, key) ? links[key] : undefined;
  if (!link) {
    throw new Error(`No published path for sent link "${key}".`);
  }
  return link;
}

function movePath(pathname: string, from: string, to: string): string | null {
  const patterns = from.split("/");
  const segments = pathname.split("/");
  if (segments.length !== patterns.length) return null;
  const params = new Map<string, string>();
  for (const [index, pattern] of patterns.entries()) {
    const segment = segments[index] ?? "";
    if (pattern.startsWith(PARAM_PREFIX)) {
      if (!segment) return null;
      params.set(pattern, segment);
    } else if (pattern !== segment) {
      return null;
    }
  }
  return to
    .split("/")
    .map((pattern) => params.get(pattern) ?? pattern)
    .join("/");
}

function withPath(source: URL, path: string, origin: string): string {
  const target = new URL(path, origin);
  target.search = source.search;
  return target.toString();
}

/** The published form of an internal URL, on `origin`. Throws on an unmapped key or path. */
export function publishedUrl(key: SentLinkKey, internalUrl: string, origin: string): string {
  const link = sentLink(key);
  if (link.internal === null) {
    throw new Error(`Sent link "${key}" is a page; use pageUrl.`);
  }
  const source = new URL(internalUrl, origin);
  const path = movePath(source.pathname, link.internal, link.published);
  if (path === null) {
    throw new Error(`${source.pathname} is not sent link "${key}" (${link.internal}).`);
  }
  return withPath(source, path, origin);
}

/** Where a stored file's content is published, as a path on the web origin. */
export function fileContentPath(workspaceId: string, fileId: string): `/${string}` {
  const params = new Map([
    [`${PARAM_PREFIX}workspaceId`, encodeURIComponent(workspaceId)],
    [`${PARAM_PREFIX}fileId`, encodeURIComponent(fileId)],
  ]);
  const path = SENT_LINKS.fileContent.published
    .split("/")
    .map((segment) => params.get(segment) ?? segment)
    .join("/");
  return `/${path.replace(/^\//, "")}`;
}

/** A page the web app renders itself, on `origin`. Throws on an unmapped key or a forwarded link. */
export function pageUrl(key: SentLinkKey, origin: string): string {
  const link = sentLink(key);
  if (link.internal !== null) {
    throw new Error(`Sent link "${key}" is forwarded, not a page.`);
  }
  return new URL(link.published, origin).toString();
}

/** The internal URL a published request forwards to, or null when nothing is published there. */
export function internalUrlFor(requestUrl: string, apiOrigin: string): string | null {
  const source = new URL(requestUrl);
  for (const link of forwarded) {
    const path = movePath(source.pathname, link.published, link.internal);
    if (path !== null) return withPath(source, path, apiOrigin);
  }
  return null;
}

// URL parsing collapses dot segments, so "/.//host" and "/./\host" arrive
// as a pathname starting "//": relayed as a relative Location, that is a
// protocol-relative redirect to another host.
const LEADING_SEPARATORS = /^[\\/]+/;
// Anything else is relative, "\/host" included, which parses to another host.
const ABSOLUTE_URL = /^[a-z][a-z\d+.-]*:/i;

function publishedPath(pathname: string): string {
  for (const link of forwarded) {
    const path = movePath(pathname, link.internal, link.published);
    if (path !== null) return path;
  }
  return pathname;
}

/**
 * A redirect the api answered, as an absolute URL on `webOrigin`. A relative
 * one or one on any of `apiOrigins` moves there, an internal path in the
 * table becoming its published path; any other origin passes through.
 */
export function publishedLocation(
  location: string,
  apiOrigins: readonly string[],
  webOrigin: string,
): string {
  const web = new URL(webOrigin);
  const target = new URL(location, web);
  const relative = !ABSOLUTE_URL.test(location);
  const ours = relative || [web.origin, ...apiOrigins].includes(target.origin);
  if (!ours) return location;
  const moved = new URL(web.origin);
  moved.pathname = publishedPath(target.pathname).replace(LEADING_SEPARATORS, "/");
  moved.search = target.search;
  moved.hash = target.hash;
  return moved.toString();
}
