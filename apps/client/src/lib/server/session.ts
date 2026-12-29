import { createSessionReader } from "@anbase/next";
import { cache } from "react";
import { z } from "zod";
import { apiOrigin, cookieHeader, fetchAsVisitor } from "./api-origin";

const SESSION_PATH = "/api/auth/get-session";

const sessionSchema = z.object({
  session: z.object({ expiresAt: z.coerce.date() }),
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    image: z.string().nullish(),
  }),
});

export type SignedInUser = z.output<typeof sessionSchema>["user"];

function parseSession(body: unknown): SignedInUser | null {
  const result = sessionSchema.safeParse(body);
  if (!result.success) return null;
  const isActive = result.data.session.expiresAt.getTime() > Date.now();
  return isActive ? result.data.user : null;
}

/** The signed-in user, re-validated against the api once per request; null when signed out. */
export const getSignedInUser = cache(
  createSessionReader({
    sessionUrl: new URL(SESSION_PATH, apiOrigin()).toString(),
    readCookieHeader: cookieHeader,
    parse: parseSession,
    fetcher: fetchAsVisitor,
  }),
);
