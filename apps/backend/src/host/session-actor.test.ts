import { describe, expect, test } from "bun:test";
import { auth } from "../lib/auth";
import { createSessionActorResolver, type SessionReader, type SessionUser } from "./session-actor";

const USER: SessionUser = { id: "user-1", name: "Ada", email: "ada@example.test" };

function readerReturning(user: SessionUser | null): SessionReader & { seen: Headers[] } {
  const seen: Headers[] = [];
  return {
    seen,
    async getSession({ headers }) {
      seen.push(headers);
      return user === null ? null : { user };
    },
  };
}

function request(cookie?: string): Request {
  const headers = new Headers();
  if (cookie !== undefined) headers.set("cookie", cookie);
  return new Request("http://localhost/api/workspaces/ws-1/installations", { headers });
}

describe("session actor", () => {
  test("a signed-in session becomes a user actor", async () => {
    const reader = readerReturning(USER);
    const actor = await createSessionActorResolver(reader, [])(request("session=abc"));
    expect(actor).toEqual({ kind: "user", id: "user-1", userId: "user-1", label: "Ada" });
    expect(reader.seen[0]?.get("cookie")).toBe("session=abc");
  });

  test("a blank name falls back to the email", async () => {
    const actor = await createSessionActorResolver(
      readerReturning({ ...USER, name: "  " }),
      [],
    )(request());
    expect(actor?.label).toBe("ada@example.test");
  });

  test("no session resolves to no actor", async () => {
    expect(await createSessionActorResolver(readerReturning(null), [])(request())).toBeNull();
  });

  test("the auth instance is a session reader and a request without a cookie has no actor", async () => {
    expect(await createSessionActorResolver(auth.api, [])(request())).toBeNull();
  });
});
