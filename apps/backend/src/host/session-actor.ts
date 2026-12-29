import { ForbiddenError } from "@anbase/errors";
import type { Actor } from "@khizana/host-sdk";
import type { ActorResolver } from "../modules/shared/call-context";

export interface SessionUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}

export interface SessionReader {
  getSession(input: { headers: Headers }): Promise<{ readonly user: SessionUser } | null>;
}

function actorLabel(user: SessionUser): string {
  const name = user.name.trim();
  return name === "" ? user.email : name;
}

export function toSessionActor(user: SessionUser): Actor {
  return { kind: "user", id: user.id, userId: user.id, label: actorLabel(user) };
}

const READING_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Browsers send the session cookie from any page on the same site, which includes another port
 * and a sibling subdomain. Only `Origin` tells those apart from the app's own pages.
 */
function refuseOtherOrigins(request: Request, trustedOrigins: readonly string[]): void {
  if (READING_METHODS.has(request.method)) return;
  const origin = request.headers.get("origin");
  if (origin === null || trustedOrigins.includes(origin)) return;
  throw new ForbiddenError();
}

export function createSessionActorResolver(
  sessions: SessionReader,
  trustedOrigins: readonly string[],
): ActorResolver {
  return async (request) => {
    refuseOtherOrigins(request, trustedOrigins);
    const session = await sessions.getSession({ headers: request.headers });
    if (session === null) return null;
    return toSessionActor(session.user);
  };
}
