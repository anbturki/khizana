import { createGetUrl } from "fumadocs-core/source";

export const appName = "Khizana";
export const docsRoute = "/docs";
export const docsImageRoute = "/og/docs";

export const gitConfig = {
  user: "anbturki",
  repo: "khizana",
  branch: "main",
};

export const REPOSITORY_URL = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
export const LICENCE_URL = `${REPOSITORY_URL}/blob/${gitConfig.branch}/LICENSE`;
export const NOTICES_URL = `${REPOSITORY_URL}/blob/${gitConfig.branch}/site/THIRD_PARTY_NOTICES.md`;

export const DOCS = {
  introduction: "/docs",
  getStarted: "/docs/get-started",
  pages: "/docs/apps/pages",
  work: "/docs/apps/work",
  gym: "/docs/apps/gym",
  mailbox: "/docs/apps/mailbox",
  practice: "/docs/apps/client-call-practice",
  connectAgent: "/docs/connect-an-agent",
  writeAnApp: "/docs/write-a-mini-app",
  security: "/docs/security",
} as const;

export const basePath = process.env.NEXT_PUBLIC_DOCS_BASE_PATH ?? "";

export const SITE_ORIGIN = "https://khizana.aliturki.com";

/** Public address of a path, in the form the server answers with 200: no trailing slash. */
export function siteUrl(path: string) {
  return `${SITE_ORIGIN}${basePath}${path}`;
}

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, "image.png"];

  return { segments, url: getImageUrl(segments, page.locale) };
}
