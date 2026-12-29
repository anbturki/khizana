import { treaty } from "@elysiajs/eden";
import type { App } from "@khizana/backend";

const LOCAL_WEB_ORIGIN = "http://localhost:3960";

// Same origin as the page, so the session cookie rides along; next.config's
// /api rewrite forwards to the api. Calls only run in the browser.
function webOrigin(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.WEB_APP_URL ?? LOCAL_WEB_ORIGIN;
}

export const hostApi = treaty<App>(webOrigin());
