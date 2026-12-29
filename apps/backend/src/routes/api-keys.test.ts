import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { API_KEY_OWNER_KIND, API_KEY_VERIFY_CODE, bearerToken, hashApiKey } from "@anbase/auth";
import { NotFoundError } from "@anbase/errors";
import { createLogger } from "@anbase/logger";
import { apikey, database } from "@khizana/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { app } from "../index";
import { createApiKeyVerifierAdapter } from "../lib/api-key-verifier";
import { auth } from "../lib/auth";
import {
  API_KEY_CONFIG,
  API_KEY_FORMAT,
  API_KEY_SCOPE_STATEMENT,
  API_KEY_SCOPES,
} from "../lib/auth-api-keys";
import { ORGANIZATION_ROLES } from "../lib/auth-organization";
import { organizationGuard } from "../lib/organization-guard";
import { API_ORIGIN, post, sessionFor, testAddresses, watchOutbox } from "./testing/auth-flows";
import {
  HTTP_STATUS,
  join,
  personalOrganizationOf,
  type SignedInUser,
  signUp,
} from "./testing/organization-flows";

const outbox = watchOutbox();
const addresses = testAddresses("api-keys");
const verifier = createApiKeyVerifierAdapter(
  createLogger({ name: "api-keys-test", level: "silent" }),
);
const [READ, WRITE] = API_KEY_SCOPES;
const [, EDITOR] = ORGANIZATION_ROLES;

const API_KEY_PATHS = {
  create: "/api/auth/api-key/create",
  update: "/api/auth/api-key/update",
  delete: "/api/auth/api-key/delete",
} as const;

const SECONDS_PER_DAY = 86_400;
const MS_PER_DAY = SECONDS_PER_DAY * 1000;
const MAX_EXPIRY_DAYS = 365;
const PAST = new Date(Date.now() - 60_000);
const BETTER_AUTH_KEY_HEADER = "x-api-key";
const SESSION_PATH = "/api/auth/get-session";

afterAll(async () => {
  outbox.restore();
  await addresses.cleanUp();
});

const createdKey = z.object({ id: z.string(), key: z.string(), expiresAt: z.coerce.date() });
type CreatedKey = z.infer<typeof createdKey>;

function newUser(): Promise<SignedInUser> {
  return signUp(outbox, addresses.next());
}

async function createInBrowser(owner: SignedInUser, body: object = {}): Promise<CreatedKey> {
  const created = await post(API_KEY_PATHS.create, { name: "test key", ...body }, owner.cookie);
  expect(created.status).toBe(HTTP_STATUS.ok);
  return createdKey.parse(created.body);
}

async function createOnServer(userId: string, scopes: readonly string[]): Promise<CreatedKey> {
  const created = await auth.api.createApiKey({
    body: {
      userId,
      name: "server key",
      expiresIn: SECONDS_PER_DAY,
      permissions: { [API_KEY_SCOPE_STATEMENT]: [...scopes] },
    },
  });
  return createdKey.parse(created);
}

function withLastCharacterChanged(key: string): string {
  const replacement = key.endsWith("A") ? "B" : "A";
  return `${key.slice(0, -1)}${replacement}`;
}

function withBearer(token: string): Request {
  return new Request(API_ORIGIN, { headers: { authorization: `Bearer ${token}` } });
}

async function sessionWith(headers: Record<string, string>): Promise<unknown> {
  const response = await app.handle(new Request(`${API_ORIGIN}${SESSION_PATH}`, { headers }));
  return response.json();
}

async function verifyFromRequest(request: Request, scopes: readonly string[] = []) {
  const token = bearerToken(request);
  if (token === null) throw new Error("The request carries no bearer token.");
  return verifier.verify(token, { scopes });
}

describe("a user's API key", () => {
  let owner: SignedInUser;

  beforeAll(async () => {
    owner = await newUser();
  });

  test("a request with Authorization: Bearer <key> resolves the user who owns the key", async () => {
    const created = await createOnServer(owner.userId, [READ]);

    const result = await verifyFromRequest(withBearer(created.key), [READ]);

    expect(result).toMatchObject({
      ok: true,
      principal: {
        keyId: created.id,
        owner: { kind: API_KEY_OWNER_KIND.user, userId: owner.userId },
        scopes: [READ],
      },
    });
  });

  test("the key has the Khizana format and only its hash is stored", async () => {
    const created = await createOnServer(owner.userId, [READ]);
    const [row] = await database.db.select().from(apikey).where(eq(apikey.id, created.id));

    expect(created.key.startsWith(API_KEY_FORMAT.prefix)).toBe(true);
    expect(API_KEY_FORMAT.isWellFormed(created.key)).toBe(true);
    expect(row?.key).toBe(await hashApiKey(created.key));
    expect(row?.key).not.toContain(created.key);
  });

  test("a key without the required scope is refused, and one with it passes", async () => {
    const readOnly = await createOnServer(owner.userId, [READ]);
    const readWrite = await createOnServer(owner.userId, [READ, WRITE]);

    const refused = await verifier.verify(readOnly.key, { scopes: [WRITE] });
    const allowed = await verifier.verify(readWrite.key, { scopes: [WRITE] });

    expect(refused).toEqual({ ok: false, code: API_KEY_VERIFY_CODE.insufficient_scope });
    expect(allowed.ok).toBe(true);
  });

  test("a key made in the browser belongs to the signed-in user and carries no scope", async () => {
    const created = await createInBrowser(owner);

    expect(await verifier.verify(created.key)).toMatchObject({
      ok: true,
      principal: { owner: { kind: API_KEY_OWNER_KIND.user, userId: owner.userId }, scopes: [] },
    });
    expect(await verifier.verify(created.key, { scopes: [READ] })).toEqual({
      ok: false,
      code: API_KEY_VERIFY_CODE.insufficient_scope,
    });
  });

  test("the browser cannot choose a key's scopes or prefix", async () => {
    const withScopes = await post(
      API_KEY_PATHS.create,
      { permissions: { [API_KEY_SCOPE_STATEMENT]: [WRITE] } },
      owner.cookie,
    );
    const withPrefix = await post(API_KEY_PATHS.create, { prefix: "evil_" }, owner.cookie);

    expect(withScopes.status).toBe(HTTP_STATUS.badRequest);
    expect(withPrefix.status).toBe(HTTP_STATUS.badRequest);
  });

  test("a scope outside read and write is refused on the server too", async () => {
    const attempt = createOnServer(owner.userId, ["admin"]);

    await expect(attempt).rejects.toThrow();
  });

  test("every key expires, at most after the maximum lifetime", async () => {
    const created = await createInBrowser(owner);
    const tooLong = await post(
      API_KEY_PATHS.create,
      { expiresIn: (MAX_EXPIRY_DAYS + 1) * SECONDS_PER_DAY },
      owner.cookie,
    );

    const lifetimeDays = (created.expiresAt.getTime() - Date.now()) / MS_PER_DAY;
    expect(lifetimeDays).toBeGreaterThan(MAX_EXPIRY_DAYS - 1);
    expect(lifetimeDays).toBeLessThanOrEqual(MAX_EXPIRY_DAYS);
    expect(tooLong.status).toBe(HTTP_STATUS.badRequest);
  });

  test("a revoked key is refused", async () => {
    const created = await createInBrowser(owner);
    expect((await verifier.verify(created.key)).ok).toBe(true);

    const revoked = await post(API_KEY_PATHS.delete, { keyId: created.id }, owner.cookie);

    expect(revoked.status).toBe(HTTP_STATUS.ok);
    expect(await verifier.verify(created.key)).toEqual({
      ok: false,
      code: API_KEY_VERIFY_CODE.unknown,
    });
  });

  test("a disabled key is refused", async () => {
    const created = await createInBrowser(owner);

    const disabled = await post(
      API_KEY_PATHS.update,
      { keyId: created.id, enabled: false },
      owner.cookie,
    );

    expect(disabled.status).toBe(HTTP_STATUS.ok);
    expect(await verifier.verify(created.key)).toEqual({
      ok: false,
      code: API_KEY_VERIFY_CODE.disabled,
    });
  });

  test("an expired key is refused", async () => {
    const created = await createInBrowser(owner);
    await database.db.update(apikey).set({ expiresAt: PAST }).where(eq(apikey.id, created.id));

    expect(await verifier.verify(created.key)).toEqual({
      ok: false,
      code: API_KEY_VERIFY_CODE.expired,
    });
  });

  test("a mistyped key is refused before any lookup", async () => {
    const created = await createInBrowser(owner);
    const mistyped = withLastCharacterChanged(created.key);

    expect(await verifier.verify(mistyped)).toEqual({
      ok: false,
      code: API_KEY_VERIFY_CODE.malformed,
    });
  });

  test("another user cannot revoke the key", async () => {
    const created = await createInBrowser(owner);
    const stranger = await newUser();

    const attempt = await post(API_KEY_PATHS.delete, { keyId: created.id }, stranger.cookie);

    expect(attempt.status).toBe(HTTP_STATUS.notFound);
    expect((await verifier.verify(created.key)).ok).toBe(true);
  });

  test("a key never opens a browser session", async () => {
    const created = await createInBrowser(owner);

    expect(await sessionWith({ authorization: `Bearer ${created.key}` })).toBeNull();
    expect(await sessionWith({ [BETTER_AUTH_KEY_HEADER]: created.key })).toBeNull();
    expect(await sessionFor(owner.cookie)).toMatchObject({ user: { id: owner.userId } });
  });
});

describe("API keys and organizations", () => {
  let owner: SignedInUser;
  let editor: SignedInUser;
  let outsider: SignedInUser;
  let organizationId: string;

  beforeAll(async () => {
    owner = await newUser();
    editor = await newUser();
    outsider = await newUser();
    organizationId = await personalOrganizationOf(owner.userId);
    await join(outbox, owner, organizationId, editor, EDITOR);
  });

  test("a user's key reaches only the organizations its user belongs to", async () => {
    const created = await createOnServer(outsider.userId, [READ]);
    const result = await verifier.verify(created.key, { scopes: [READ] });
    if (!result.ok || result.principal.owner.kind !== API_KEY_OWNER_KIND.user) {
      throw new Error("The outsider's key did not resolve to the outsider.");
    }
    const { userId } = result.principal.owner;

    const theirs = await organizationGuard.require({
      organizationId: await personalOrganizationOf(outsider.userId),
      userId,
    });
    const attempt = organizationGuard.require({ organizationId, userId });

    expect(theirs.userId).toBe(outsider.userId);
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
  });

  test("an organization key is owned by the organization, not by the user who made it", async () => {
    const created = await createInBrowser(owner, {
      configId: API_KEY_CONFIG.organization,
      organizationId,
    });

    expect(await verifier.verify(created.key)).toMatchObject({
      ok: true,
      principal: { owner: { kind: API_KEY_OWNER_KIND.organization, organizationId } },
    });
  });

  test("an editor and a non-member cannot make keys for the organization", async () => {
    const body = { configId: API_KEY_CONFIG.organization, organizationId };

    const byEditor = await post(API_KEY_PATHS.create, body, editor.cookie);
    const byOutsider = await post(API_KEY_PATHS.create, body, outsider.cookie);

    expect(byEditor.status).toBe(HTTP_STATUS.forbidden);
    expect(byOutsider.status).toBe(HTTP_STATUS.forbidden);
  });
});
