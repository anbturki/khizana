import { Elysia } from "elysia";
import { appRoutes } from "./app";
import { authRoutes } from "./auth";

export const routes = new Elysia()
  .use(authRoutes)
  .use(appRoutes)
  .get("/api/healthz", () => ({ status: "ok" }));
