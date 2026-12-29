import type { AuditActor } from "@anbase/audit";
import { auth } from "./auth";

/** The signed-in user behind a request, as an audit actor; null when signed out. */
export async function sessionActor(headers: Headers): Promise<AuditActor | null> {
  const session = await auth.api.getSession({ headers });
  if (session === null) return null;
  return { kind: "user", id: session.user.id };
}
