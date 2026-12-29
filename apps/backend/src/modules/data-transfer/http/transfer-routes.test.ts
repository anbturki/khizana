import { describe, expect, test } from "bun:test";
import { errorPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import {
  DATA_TRANSFER_LIMITS,
  TRANSFER_ERROR_CODES,
  TRANSFER_FORMAT,
  TRANSFER_VERSION,
} from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import type { ActorResolver } from "../../shared/call-context";
import { userActor } from "../../shared/testing/call-context";
import { APP, createTransferHarness, WORKSPACE } from "../testing/transfer-harness";
import { transferRoutes } from "./transfer-routes";

const USER_HEADER = "x-test-user";
const logger = createLogger({ name: "transfer-routes-test", level: "silent" });
const resolveActor: ActorResolver = async (request) => {
  const userId = request.headers.get(USER_HEADER);
  return userId === null ? null : userActor(userId);
};
const base = `/api/workspaces/${WORKSPACE}/data/${APP}`;
const countsBody = z.object({ created: z.number(), replayed: z.boolean() });
const fileBody = z.object({ format: z.string(), items: z.array(z.object({ id: z.string() })) });
const body = JSON.stringify({
  format: TRANSFER_FORMAT,
  version: TRANSFER_VERSION,
  items: [{ id: "a", title: "First" }],
});

function appFor() {
  const h = createTransferHarness();
  const app = new Elysia()
    .use(errorPlugin(logger))
    .use(transferRoutes({ transfers: h.useCases, caller: { resolveActor, source: "web" } }));
  const call = (path: string, init: RequestInit = {}, user: string | null = "user-alice") =>
    app.handle(
      new Request(`http://host.test${path}`, {
        ...init,
        headers: {
          "content-type": "application/json",
          ...(typeof init.body === "string"
            ? { "content-length": String(new TextEncoder().encode(init.body).length) }
            : {}),
          ...(user === null ? {} : { [USER_HEADER]: user }),
        },
      }),
    );
  return { h, call };
}

describe("transfer routes", () => {
  test("imports a file, answers a repeat as replayed, and exports what was stored", async () => {
    const { call } = appFor();
    const first = await call(`${base}/imports/items`, { method: "POST", body });
    expect(first.status).toBe(200);
    expect(countsBody.parse(await first.json())).toEqual({ created: 1, replayed: false });
    const again = await call(`${base}/imports/items`, { method: "POST", body });
    expect(countsBody.parse(await again.json()).replayed).toBe(true);
    const out = await call(`${base}/exports/items`);
    expect(fileBody.parse(await out.json()).items).toEqual([{ id: "a" }]);
  });

  test("a body larger than the limit, or one with no declared length, is refused before it is read", async () => {
    const { call } = appFor();
    const huge = "x".repeat(DATA_TRANSFER_LIMITS.maxBytes + 2_000);
    const refused = await call(`${base}/imports/items`, { method: "POST", body: huge });
    expect(refused.status).toBe(422);
    expect(JSON.stringify(await refused.json())).toContain(TRANSFER_ERROR_CODES.tooLarge);
    const app = new Elysia().use(errorPlugin(logger)).use(
      transferRoutes({
        transfers: createTransferHarness().useCases,
        caller: { resolveActor, source: "web" },
      }),
    );
    const undeclared = new Request(`http://host.test${base}/imports/items`, {
      method: "POST",
      headers: { "content-type": "application/json", [USER_HEADER]: "user-alice" },
      body,
    });
    expect((await app.handle(undeclared)).status).toBe(422);
  });

  test("refuses a bad file, an invalid item, an unknown transfer and a missing member", async () => {
    const { call } = appFor();
    expect(
      (
        await call(`${base}/imports/items`, {
          method: "POST",
          body: JSON.stringify({ nope: true }),
        })
      ).status,
    ).toBe(422);
    const bad = JSON.stringify({
      format: TRANSFER_FORMAT,
      version: TRANSFER_VERSION,
      items: [{ id: "a" }],
    });
    expect((await call(`${base}/imports/items`, { method: "POST", body: bad })).status).toBe(422);
    expect((await call(`${base}/exports/missing`)).status).toBe(404);
    expect((await call(`${base}/exports/items`, {}, null)).status).toBe(401);
  });
});
