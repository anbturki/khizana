import { PRACTICE_APP_ID } from "@khizana/mini-app-client-call-practice";
import { GYM_APP_ID } from "@khizana/mini-app-gym";
import { MAILBOX_APP_ID } from "@khizana/mini-app-mailbox";
import { WORK_APP_ID } from "@khizana/mini-app-work";
import { appPagePath } from "@/lib/routes";
import type { AppOpener } from "./app-opener";

const BUNDLED_APPS: readonly string[] = [PRACTICE_APP_ID, GYM_APP_ID, WORK_APP_ID, MAILBOX_APP_ID];

/** Apps whose pages ship inside this web app open there; every other app opens nothing yet. */
export const openBundledApp: AppOpener = (slug, app) =>
  BUNDLED_APPS.includes(app) ? appPagePath(slug, app) : null;
