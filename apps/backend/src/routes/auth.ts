import { cors } from "@elysiajs/cors";
import { config } from "@khizana/shared/config";
import { Elysia } from "elysia";
import { auth } from "../lib/auth";

// A credentialed response cannot carry a wildcard origin, so only the trusted ones are named.
const allowedOrigins = [...config.cors.origins];

// .all, not .get + .post: plugin flows use DELETE/PATCH/PUT and browsers
// preflight with OPTIONS, all of which would 405 on a narrower matcher.
export const authRoutes = new Elysia()
  .use(cors({ origin: allowedOrigins, credentials: true }))
  .all("/api/auth/*", ({ request }) => auth.handler(request));
