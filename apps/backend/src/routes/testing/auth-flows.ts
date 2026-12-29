import { expect, spyOn } from "bun:test";
import { apikey, database, member, organization, user, verification } from "@khizana/db";
import { eq, inArray } from "drizzle-orm";
import { app } from "../../index";
import { email } from "../../lib/email";

export const API_ORIGIN = "http://localhost";
export const WEB_ORIGIN = new URL(process.env.WEB_APP_URL ?? "http://localhost:3960").origin;

const JSON_TYPE = "application/json";
const JSON_HEADERS = { "content-type": JSON_TYPE } as const;
const CODE_IN_EMAIL = /<strong>(\d{6})<\/strong>/;
const HREF_IN_EMAIL = /href="([^"]+)"/;

// better-auth's email-otp plugin keys a pending code by type and address (plugins/email-otp/utils.mjs).
export function signInCodeIdentifier(address: string): string {
  return `sign-in-otp-${address}`;
}

export interface AuthResponse {
  readonly status: number;
  readonly body: unknown;
  readonly headers: Headers;
}

async function read(response: Response): Promise<AuthResponse> {
  const isJson = response.headers.get("content-type")?.includes(JSON_TYPE) ?? false;
  const body: unknown = isJson ? await response.json() : await response.text();
  return { status: response.status, body, headers: response.headers };
}

export async function post(path: string, body: unknown, cookie?: string): Promise<AuthResponse> {
  const headers = new Headers(JSON_HEADERS);
  if (cookie !== undefined) headers.set("cookie", cookie);
  const request = new Request(`${API_ORIGIN}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return read(await app.handle(request));
}

export async function get(url: string, cookie?: string): Promise<Response> {
  const headers = cookie === undefined ? undefined : { cookie };
  return app.handle(new Request(new URL(url, API_ORIGIN), { headers }));
}

export function cookieHeader(headers: Headers): string {
  return headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export async function sessionFor(cookie: string): Promise<unknown> {
  return (await read(await get("/api/auth/get-session", cookie))).body;
}

/** Watches what the app hands the email port; the configured adapter still runs. */
export function watchOutbox() {
  const send = spyOn(email, "send");

  function lastTo(address: string): string {
    const calls = send.mock.calls.filter(([input]) => input.to === address);
    const last = calls.at(-1);
    const html = last?.[0].html;
    if (html === undefined) throw new Error(`No HTML email was sent to ${address}.`);
    return html;
  }

  function match(address: string, pattern: RegExp): string {
    const found = pattern.exec(lastTo(address))?.[1];
    if (found === undefined) throw new Error(`The last email to ${address} has no ${pattern}.`);
    return found;
  }

  return {
    codeSentTo: (address: string) => match(address, CODE_IN_EMAIL),
    linkSentTo: (address: string) => match(address, HREF_IN_EMAIL),
    restore: () => send.mockRestore(),
  };
}

export type Outbox = ReturnType<typeof watchOutbox>;

export async function requestCode(address: string): Promise<void> {
  const sent = await post("/api/auth/email-otp/send-verification-otp", {
    email: address,
    type: "sign-in",
  });
  expect(sent.status).toBe(200);
}

/** Signs `address` in with the code it was emailed and returns the session cookie. */
export async function signInWithEmailCode(outbox: Outbox, address: string): Promise<string> {
  await requestCode(address);
  const signedIn = await post("/api/auth/sign-in/email-otp", {
    email: address,
    otp: outbox.codeSentTo(address),
  });
  expect(signedIn.status).toBe(200);
  return cookieHeader(signedIn.headers);
}

export async function userIdOf(address: string): Promise<string> {
  const [owner] = await database.db.select().from(user).where(eq(user.email, address));
  if (owner === undefined) throw new Error(`No user signed up as ${address}.`);
  return owner.id;
}

// Deleting a user cascades to its memberships but not to its organizations, and API keys
// reference their owner without a foreign key.
async function removeOrganizationsAndKeysOf(addresses: readonly string[]): Promise<void> {
  const users = await database.db
    .select({ id: user.id })
    .from(user)
    .where(inArray(user.email, [...addresses]));
  const userIds = users.map((row) => row.id);
  if (!userIds.length) return;
  const memberships = await database.db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(inArray(member.userId, userIds));
  const organizationIds = memberships.map((row) => row.organizationId);
  await database.db
    .delete(apikey)
    .where(inArray(apikey.referenceId, [...userIds, ...organizationIds]));
  if (organizationIds.length) {
    await database.db.delete(organization).where(inArray(organization.id, organizationIds));
  }
}

/** Addresses unique to one test file, and their users removed afterwards. */
export function testAddresses(label: string) {
  const used: string[] = [];
  return {
    next(): string {
      const address = `${label}-${crypto.randomUUID()}@example.test`;
      used.push(address);
      return address;
    },
    async cleanUp(): Promise<void> {
      if (!used.length) return;
      await removeOrganizationsAndKeysOf(used);
      await database.db.delete(user).where(inArray(user.email, used));
      await database.db
        .delete(verification)
        .where(inArray(verification.identifier, used.map(signInCodeIdentifier)));
    },
  };
}
