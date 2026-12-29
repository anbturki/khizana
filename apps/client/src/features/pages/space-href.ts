import { pagePath } from "@/lib/routes";
import type { Space } from "./api";

/** Where a space opens: its landing page when it has one, else its root page. */
export function spaceHref(slug: string, space: Pick<Space, "landingPageId" | "rootPageId">) {
  return pagePath(slug, space.landingPageId ?? space.rootPageId);
}
