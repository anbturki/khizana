import { createElysiaApp } from "@anbase/elysia";
import { config } from "@khizana/shared/config";
import { build } from "./app";
import { startHostTick } from "./routes/app";

const { app } = createElysiaApp("bun", build);

export { app };
export type App = typeof app;

// Only the container's own network reaches the API there; on a developer's computer nobody else may.
const HOSTNAME = config.env.isProduction ? "0.0.0.0" : "127.0.0.1";

export function start(): void {
  app.listen({ port: config.server.port, hostname: HOSTNAME });
  startHostTick();
}
