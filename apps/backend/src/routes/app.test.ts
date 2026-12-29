import { afterAll, describe, expect, test } from "bun:test";
import type { ListEnvelope } from "@anbase/db";
import { database, user } from "@khizana/db";
import { eq } from "drizzle-orm";
import { loadHostEnv } from "../host/host-env";
import { app } from "../index";
import { auth } from "../lib/auth";
import type { CatalogEntry } from "../modules/mini-apps/core/views";

const ORIGIN = "http://localhost";
const WORKSPACE = "/api/workspaces/ws-unknown";
const HOST_ROUTES = [
  "/api/apps",
  `${WORKSPACE}/installations`,
  `${WORKSPACE}/links`,
  `${WORKSPACE}/search?q=probe`,
];

const email = `host-mount-${crypto.randomUUID()}@example.com`;

function get(path: string, cookie?: string) {
  const headers = cookie === undefined ? undefined : { cookie };
  return app.handle(new Request(`${ORIGIN}${path}`, { headers }));
}

async function signIn(): Promise<string> {
  const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
  const response = await app.handle(
    new Request(`${ORIGIN}/api/auth/sign-in/email-otp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, otp }),
    }),
  );
  expect(response.status).toBe(200);
  const pairs = response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]);
  return pairs.join("; ");
}

afterAll(async () => {
  await database.db.delete(user).where(eq(user.email, email));
});

describe("the host is mounted in the app", () => {
  test.each(HOST_ROUTES)("GET %s without a session is 401", async (path) => {
    const response = await get(path);
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: "unauthenticated" });
  });

  test("a signed-in caller lists the apps this environment runs", async () => {
    const cookie = await signIn();
    const response = await get("/api/apps", cookie);
    expect(response.status).toBe(200);
    const body: ListEnvelope<CatalogEntry> = await response.json();
    expect(body.data.map((entry) => entry.app)).toEqual([...loadHostEnv(process.env).miniApps]);
  });

  test("a signed-in caller outside the workspace gets not found", async () => {
    const cookie = await signIn();
    const response = await get(`${WORKSPACE}/installations`, cookie);
    expect(response.status).toBe(404);
  });
});
