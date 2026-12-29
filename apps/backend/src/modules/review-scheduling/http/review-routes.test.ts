import { describe, expect, test } from "bun:test";
import { errorPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { Elysia } from "elysia";
import { z } from "zod";
import type { ActorResolver } from "../../shared/call-context";
import { userActor } from "../../shared/testing/call-context";
import { APP, createReviewHarness, WORKSPACE } from "../testing/review-harness";
import { reviewRoutes } from "./review-routes";

const USER_HEADER = "x-test-user";
const logger = createLogger({ name: "review-routes-test", level: "silent" });
const resolveActor: ActorResolver = async (request) => {
  const userId = request.headers.get(USER_HEADER);
  return userId === null ? null : userActor(userId);
};
const dueBody = z.object({ data: z.array(z.object({ itemId: z.string() })) });
const removedBody = z.object({ removed: z.number() });
const base = `/api/workspaces/${WORKSPACE}/review/${APP}`;

function appFor() {
  const h = createReviewHarness();
  const app = new Elysia()
    .use(errorPlugin(logger))
    .use(reviewRoutes({ reviews: h.useCases, caller: { resolveActor, source: "web" } }));
  const call = (path: string, init: RequestInit = {}, user: string | null = "user-alice") =>
    app.handle(
      new Request(`http://host.test${path}`, {
        ...init,
        headers: {
          "content-type": "application/json",
          ...(user === null ? {} : { [USER_HEADER]: user }),
        },
      }),
    );
  return { h, call };
}

const rating = (grade: string) => ({
  method: "POST",
  body: JSON.stringify({ itemKind: "reply", itemId: "r1", grade }),
});

describe("review routes", () => {
  test("records a rating and returns the schedule", async () => {
    const { call } = appFor();
    const response = await call(`${base}/ratings`, rating("good"));
    expect(response.status).toBe(200);
    expect(z.object({ reps: z.number() }).parse(await response.json()).reps).toBe(1);
  });

  test("due is empty at first, then lists what came due", async () => {
    const { h, call } = appFor();
    await call(`${base}/ratings`, rating("again"));
    expect(dueBody.parse(await (await call(`${base}/due`)).json()).data).toEqual([]);
    h.advance(400 * 86_400_000);
    expect(dueBody.parse(await (await call(`${base}/due`)).json()).data).toHaveLength(1);
  });

  test("refuses a bad grade, an unknown limit shape and a missing member", async () => {
    const { call } = appFor();
    expect((await call(`${base}/ratings`, rating("perfect"))).status).toBe(422);
    expect((await call(`${base}/due?limit=0`)).status).toBe(422);
    expect((await call(`${base}/due`, {}, null)).status).toBe(401);
  });

  test("forget and reset", async () => {
    const { call } = appFor();
    await call(`${base}/ratings`, rating("good"));
    expect((await call(`${base}/items/reply/r1`, { method: "DELETE" })).status).toBe(204);
    await call(`${base}/ratings`, rating("good"));
    const reset = await call(base, { method: "DELETE" });
    expect(removedBody.parse(await reset.json()).removed).toBe(1);
  });
});
