import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { API_KEY_OWNER_KIND, bearerToken } from "@anbase/auth";
import { errorPlugin, requestIdPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { apikey, database, organization, user } from "@khizana/db";
import type { Actor } from "@khizana/host-sdk";
import { eq } from "drizzle-orm";
import { Elysia } from "elysia";
import { z } from "zod";
import { loadHostEnv } from "../host/host-env";
import { app } from "../index";
import { createApiKeyVerifierAdapter } from "../lib/api-key-verifier";
import { auth } from "../lib/auth";
import { MINI_APP_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import type { ActorResolver } from "../modules/shared/call-context";
import { createAppHost } from "./app";
import { API_ORIGIN, testAddresses, watchOutbox } from "./testing/auth-flows";
import { personalOrganizationOf, type SignedInUser, signUp } from "./testing/organization-flows";

const outbox = watchOutbox();
const addresses = testAddresses("host-workspace");
const logger = createLogger({ name: "host-workspace-test", level: "silent" });
const FIXTURE = "fixture";
const SECONDS_PER_DAY = 86_400;

const STATUS = { ok: 200, created: 201, unauthorized: 401, notFound: 404 } as const;

afterAll(async () => {
  outbox.restore();
  await addresses.cleanUp();
});

// The app's own wiring, with the fixture app on whatever this environment names.
function hostApp(resolveActor?: ActorResolver) {
  const env = { ...loadHostEnv(process.env), miniApps: [FIXTURE] as const };
  const host = createAppHost(env, resolveActor);
  return new Elysia().use(requestIdPlugin).use(errorPlugin(logger)).use(host.routes);
}

interface Sent {
  readonly status: number;
  readonly body: unknown;
}

async function sendTo(
  target: { handle(request: Request): Promise<Response> },
  method: string,
  path: string,
  headers: Record<string, string>,
  body?: unknown,
): Promise<Sent> {
  const all = new Headers(headers);
  if (body !== undefined) all.set("content-type", "application/json");
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const response = await target.handle(
    new Request(`${API_ORIGIN}${path}`, { method, headers: all, body: payload }),
  );
  const text = await response.text();
  return { status: response.status, body: text === "" ? null : JSON.parse(text) };
}

const activityActions = z.object({
  object: z.literal("list"),
  data: z.array(z.object({ action: z.string() })),
});

describe("the fixture app in a real personal workspace", () => {
  const withFixture = hostApp();
  let person: SignedInUser;
  let personal: string;

  beforeAll(async () => {
    person = await signUp(outbox, addresses.next());
    personal = await personalOrganizationOf(person.userId);
  });

  function asPerson(method: string, rest: string, body?: unknown) {
    const path = `/api/workspaces/${personal}${rest}`;
    return sendTo(withFixture, method, path, { cookie: person.cookie }, body);
  }

  test("installs, disables, enables and answers an operation, each change in the activity feed", async () => {
    const installed = await asPerson("PUT", `/installations/${FIXTURE}`, {
      audience: "all_members",
      activationPolicy: "default_on",
      grant: ["references.read"],
    });
    expect(installed.status).toBe(STATUS.created);

    expect((await asPerson("POST", `/installations/${FIXTURE}/disable`)).status).toBe(STATUS.ok);
    const whileDisabled = await asPerson("GET", `/apps/${FIXTURE}/ping`);
    expect(whileDisabled.status).toBe(STATUS.notFound);

    expect((await asPerson("POST", `/installations/${FIXTURE}/enable`)).status).toBe(STATUS.ok);
    const ping = await asPerson("GET", `/apps/${FIXTURE}/ping`);
    expect(ping).toEqual({ status: STATUS.ok, body: { pong: true, greeting: "hi" } });

    const feed = await sendTo(app, "GET", `/api/workspaces/${personal}/activity`, {
      cookie: person.cookie,
    });
    expect(feed.status).toBe(STATUS.ok);
    const actions = activityActions.parse(feed.body).data.map((item) => item.action);
    const changes = [
      MINI_APP_AUDIT_ACTIONS.installed,
      MINI_APP_AUDIT_ACTIONS.disabled,
      MINI_APP_AUDIT_ACTIONS.enabled,
    ];
    expect(actions.toSorted()).toEqual(changes.toSorted());
  });
});

describe("an API key whose user was deleted", () => {
  const verifier = createApiKeyVerifierAdapter(logger);

  const keyActor: ActorResolver = async (request) => {
    const token = bearerToken(request);
    if (token === null) return null;
    const verified = await verifier.verify(token);
    if (!verified.ok || verified.principal.owner.kind !== API_KEY_OWNER_KIND.user) return null;
    const { userId } = verified.principal.owner;
    const actor: Actor = { kind: "user", id: userId, userId, label: userId };
    return actor;
  };
  const withKeys = hostApp(keyActor);

  let keyId: string;
  let token: string;
  let userId: string;
  let personal: string;

  beforeAll(async () => {
    const person = await signUp(outbox, addresses.next());
    userId = person.userId;
    personal = await personalOrganizationOf(userId);
    const created = await auth.api.createApiKey({
      body: { userId, name: "deleted-user probe", expiresIn: SECONDS_PER_DAY },
    });
    keyId = created.id;
    token = created.key;
  });

  afterAll(async () => {
    await database.db.delete(apikey).where(eq(apikey.id, keyId));
    await database.db.delete(organization).where(eq(organization.id, personal));
  });

  const asKey = (path: string) =>
    sendTo(withKeys, "GET", path, { authorization: `Bearer ${token}` });

  test("reaches no workspace once the user is gone, because the key no longer verifies", async () => {
    const installations = `/api/workspaces/${personal}/installations`;
    expect((await asKey(installations)).status).toBe(STATUS.ok);

    await database.db.delete(user).where(eq(user.id, userId));

    expect((await verifier.verify(token)).ok).toBe(false);
    expect((await asKey(installations)).status).toBe(STATUS.unauthorized);
    expect((await asKey("/api/workspaces")).status).toBe(STATUS.unauthorized);
  });
});
