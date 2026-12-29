import { accessLogPlugin, errorPlugin, requestIdPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { config } from "@khizana/shared/config";
import type { Elysia } from "elysia";
import { routes } from "./routes";

const logger = createLogger({ name: "api", level: config.log.level });

export function build(server: Elysia) {
  return server
    .use(requestIdPlugin)
    .use(errorPlugin(logger))
    .use(accessLogPlugin(logger, { skipPaths: ["/api/healthz"] }))
    .use(routes);
}
