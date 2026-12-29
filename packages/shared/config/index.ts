import { blankAsUnset, loadEnv } from "@anbase/env";
import { z } from "zod";
import { appConfig } from "./app";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3961),
  DATABASE_URL: blankAsUnset(z.string()),
  TRUSTED_ORIGINS: z.string().default(""),
  WEB_APP_URL: z.string().default("http://localhost:3960"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

const env = loadEnv(schema);

// The web app's own origin is always trusted, so a blank TRUSTED_ORIGINS still lets people sign in.
function trustedOrigins(): readonly string[] {
  const listed = env.TRUSTED_ORIGINS.split(",").map((origin) => origin.trim());
  const loopback = env.WEB_APP_URL.replace(/^http:\/\/localhost(?=[:/]|$)/, "http://127.0.0.1");
  const origins = [env.WEB_APP_URL, loopback, ...listed].filter((origin) => URL.canParse(origin));
  return [...new Set(origins.map((origin) => new URL(origin).origin))];
}

export const config = {
  env: {
    nodeEnv: env.NODE_ENV,
    isDevelopment: env.NODE_ENV !== "production",
    isProduction: env.NODE_ENV === "production",
  },
  server: {
    port: env.PORT,
  },
  database: {
    url: env.DATABASE_URL,
  },
  cors: {
    origins: trustedOrigins(),
  },
  log: {
    level: env.LOG_LEVEL,
  },
  app: appConfig,
} as const;
