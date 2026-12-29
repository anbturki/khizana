import { describe, expect, test } from "bun:test";
import { errorPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { Elysia } from "elysia";
import { z } from "zod";
import type { ActorResolver } from "../../shared/call-context";
import { userActor } from "../../shared/testing/call-context";
import { createReminderHarness, WORKSPACE } from "../testing/reminder-harness";
import { reminderRoutes } from "./reminder-routes";

const USER_HEADER = "x-test-user";
const JSON_TYPE = "application/json";
const listBody = z.object({
  timeZone: z.string(),
  data: z.array(z.object({ app: z.string(), key: z.string(), enabled: z.boolean() })),
});
const updatedBody = z.object({ enabled: z.boolean(), timeOfDay: z.string() });
const logger = createLogger({ name: "reminder-routes-test", level: "silent" });
const resolveActor: ActorResolver = async (request) => {
  const userId = request.headers.get(USER_HEADER);
  return userId === null ? null : userActor(userId);
};

function appFor() {
  const h = createReminderHarness();
  const app = new Elysia()
    .use(errorPlugin(logger))
    .use(reminderRoutes({ reminders: h.useCases, caller: { resolveActor, source: "web" } }));
  const call = (path: string, init: RequestInit = {}, user: string | null = "user-alice") =>
    app.handle(
      new Request(`http://host.test${path}`, {
        ...init,
        headers: { "content-type": JSON_TYPE, ...(user === null ? {} : { [USER_HEADER]: user }) },
      }),
    );
  return { h, call };
}

const base = `/api/workspaces/${WORKSPACE}/reminders`;

describe("reminder routes", () => {
  test("lists the declared reminders with the member's time zone", async () => {
    const { call } = appFor();
    const response = await call(base);
    expect(response.status).toBe(200);
    const body = listBody.parse(await response.json());
    expect(body.timeZone).toBe("UTC");
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({ app: "practice", key: "daily", enabled: false });
  });

  test("turns a reminder on and sets a time", async () => {
    const { call } = appFor();
    const response = await call(`${base}/practice/daily`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: true, timeOfDay: "08:15" }),
    });
    expect(response.status).toBe(200);
    expect(updatedBody.parse(await response.json())).toEqual({ enabled: true, timeOfDay: "08:15" });
  });

  test("refuses a malformed time and an unknown reminder", async () => {
    const { call } = appFor();
    expect(
      (
        await call(`${base}/practice/daily`, {
          method: "PATCH",
          body: JSON.stringify({ timeOfDay: "8am" }),
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await call(`${base}/practice/missing`, {
          method: "PATCH",
          body: JSON.stringify({ enabled: true }),
        })
      ).status,
    ).toBe(404);
  });

  test("marks the day done and sets the member's time zone", async () => {
    const { call } = appFor();
    expect((await call(`${base}/practice/daily/satisfy`, { method: "POST" })).status).toBe(204);
    expect(
      (
        await call("/api/me/time_zone", {
          method: "PUT",
          body: JSON.stringify({ timeZone: "Asia/Riyadh" }),
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await call("/api/me/time_zone", {
          method: "PUT",
          body: JSON.stringify({ timeZone: "Mars/Base" }),
        })
      ).status,
    ).toBe(422);
  });

  test("a call with no signed-in member is refused", async () => {
    const { call } = appFor();
    expect((await call(base, {}, null)).status).toBe(401);
  });
});
