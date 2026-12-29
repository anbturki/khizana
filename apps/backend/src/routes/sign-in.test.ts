import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { database, session, user, verification } from "@khizana/db";
import { internalUrlFor } from "@khizana/shared/sent-links";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { app } from "../index";
import { email } from "../lib/email";
import {
  API_ORIGIN,
  cookieHeader,
  get,
  post,
  requestCode,
  sessionFor,
  signInCodeIdentifier,
  signInWithEmailCode,
  testAddresses,
  userIdOf,
  WEB_ORIGIN,
  watchOutbox,
} from "./testing/auth-flows";

const outbox = watchOutbox();
const addresses = testAddresses("sign-in");
const INTERNAL_MOUNT = "/api/";
const SIGN_IN_LINK_PATH = "/auth/sign-in-link";
const GOOGLE_CALLBACK_PATH = "/auth/callback/google";
const GOOGLE_AUTHORIZE_ORIGIN = "https://accounts.google.com";
const PAST = new Date(Date.now() - 60_000);
const FOUND = 302;
const CODE_SPACE = 1_000_000;

afterAll(async () => {
  outbox.restore();
  await addresses.cleanUp();
});

const socialStart = z.object({ url: z.url(), redirect: z.literal(true) });

async function sessionRowsOf(address: string) {
  const [owner] = await database.db.select().from(user).where(eq(user.email, address));
  if (owner === undefined) return [];
  return database.db.select().from(session).where(eq(session.userId, owner.id));
}

function anotherCode(code: string): string {
  return String((Number(code) + 1) % CODE_SPACE).padStart(code.length, "0");
}

async function requestLink(address: string): Promise<URL> {
  const sent = await post("/api/auth/sign-in/magic-link", { email: address, callbackURL: "/" });
  expect(sent.status).toBe(200);
  return new URL(outbox.linkSentTo(address));
}

function requestLinkFrom(address: string, visitor: string): Promise<Response> {
  return app.handle(
    new Request(`${API_ORIGIN}/api/auth/sign-in/magic-link`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": visitor },
      body: JSON.stringify({ email: address, callbackURL: "/" }),
    }),
  );
}

function forwarded(link: URL): string {
  const internal = internalUrlFor(link.toString(), API_ORIGIN);
  if (internal === null) throw new Error(`${link.pathname} is not a published sent link.`);
  return internal;
}

describe("email code sign-in", () => {
  test("the emailed code signs the user in and writes a session row", async () => {
    const address = addresses.next();
    const cookie = await signInWithEmailCode(outbox, address);

    expect(await sessionFor(cookie)).toMatchObject({ user: { email: address } });
    expect(await sessionRowsOf(address)).toHaveLength(1);
  });

  test("a wrong code is refused, and the right one still works", async () => {
    const address = addresses.next();
    await requestCode(address);
    const code = outbox.codeSentTo(address);

    const wrong = await post("/api/auth/sign-in/email-otp", {
      email: address,
      otp: anotherCode(code),
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body).toMatchObject({ code: "INVALID_OTP" });

    const right = await post("/api/auth/sign-in/email-otp", { email: address, otp: code });
    expect(right.status).toBe(200);
  });

  test("a code signs in once", async () => {
    const address = addresses.next();
    await signInWithEmailCode(outbox, address);

    const reused = await post("/api/auth/sign-in/email-otp", {
      email: address,
      otp: outbox.codeSentTo(address),
    });
    expect(reused.status).toBe(400);
  });

  test("an expired code is refused", async () => {
    const address = addresses.next();
    await requestCode(address);
    await database.db
      .update(verification)
      .set({ expiresAt: PAST })
      .where(eq(verification.identifier, signInCodeIdentifier(address)));

    const late = await post("/api/auth/sign-in/email-otp", {
      email: address,
      otp: outbox.codeSentTo(address),
    });
    expect(late.status).toBe(400);
    expect(late.body).toMatchObject({ code: "OTP_EXPIRED" });
    expect(await sessionRowsOf(address)).toHaveLength(0);
  });
});

describe("magic link sign-in", () => {
  test("the emailed link is the published path on the web origin, never the internal mount", async () => {
    const link = await requestLink(addresses.next());

    expect(link.origin).toBe(WEB_ORIGIN);
    expect(link.pathname).toBe(SIGN_IN_LINK_PATH);
    expect(link.searchParams.get("token")).toMatch(/^[A-Za-z]{32}$/);
    expect(link.toString()).not.toContain(INTERNAL_MOUNT);
  });

  test("following the link signs the user in and writes a session row", async () => {
    const address = addresses.next();
    const response = await get(forwarded(await requestLink(address)));

    expect(response.status).toBe(FOUND);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/");
    const cookie = cookieHeader(response.headers);
    expect(await sessionFor(cookie)).toMatchObject({ user: { email: address } });
    expect(await sessionRowsOf(address)).toHaveLength(1);
  });

  test("a link signs in once", async () => {
    const address = addresses.next();
    const internal = forwarded(await requestLink(address));
    await get(internal);

    const reused = await get(internal);
    expect(reused.status).toBe(FOUND);
    expect(new URL(reused.headers.get("location") ?? "").searchParams.get("error")).toBe(
      "INVALID_TOKEN",
    );
    expect(cookieHeader(reused.headers)).toBe("");
    expect(await sessionRowsOf(address)).toHaveLength(1);
  });
});

describe("Google sign-in", () => {
  test("the authorize URL returns to the published callback on the web origin", async () => {
    const started = await post("/api/auth/sign-in/social", {
      provider: "google",
      callbackURL: "/",
    });
    expect(started.status).toBe(200);

    const { url } = socialStart.parse(started.body);
    const authorize = new URL(url);
    expect(authorize.origin).toBe(GOOGLE_AUTHORIZE_ORIGIN);
    expect(authorize.searchParams.get("redirect_uri")).toBe(`${WEB_ORIGIN}${GOOGLE_CALLBACK_PATH}`);
    expect(authorize.searchParams.get("state")).not.toBeNull();
    expect(decodeURIComponent(url)).not.toContain(INTERNAL_MOUNT);
  });
});

describe("sessions", () => {
  test("an expired session is no longer a session", async () => {
    const address = addresses.next();
    const cookie = await signInWithEmailCode(outbox, address);
    expect(await sessionFor(cookie)).not.toBeNull();

    await database.db
      .update(session)
      .set({ expiresAt: PAST })
      .where(eq(session.userId, await userIdOf(address)));

    expect(await sessionFor(cookie)).toBeNull();
  });

  test("a signed-out session is no longer a session", async () => {
    const address = addresses.next();
    const cookie = await signInWithEmailCode(outbox, address);
    expect(await sessionFor(cookie)).not.toBeNull();

    const signedOut = await post("/api/auth/sign-out", {}, cookie);
    expect(signedOut.status).toBe(200);

    expect(await sessionFor(cookie)).toBeNull();
    expect(await sessionRowsOf(address)).toHaveLength(0);
  });

  test("another site's page cannot use a session to change anything", async () => {
    const cookie = await signInWithEmailCode(outbox, addresses.next());
    const upload = (origin: string) =>
      app.handle(
        new Request(`${API_ORIGIN}/api/workspaces/ws-unknown/files?app=platform&name=a.txt`, {
          method: "POST",
          headers: { cookie, origin, "content-type": "text/plain", "content-length": "1" },
          body: "a",
        }),
      );
    expect((await upload("http://localhost:3969")).status).toBe(403);
    expect((await upload(WEB_ORIGIN)).status).toBe(404);
  });
});

describe("sign-in emails", () => {
  test("one address gets a limited number, whoever asks and from wherever", async () => {
    const address = addresses.next();
    const sent = spyOn(email, "send");
    for (let i = 0; i < 25; i += 1) await requestLinkFrom(address, `203.0.113.${i}`);
    expect(sent.mock.calls.filter(([message]) => message.to === address)).toHaveLength(20);
  });
});
