import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { fixtureMiniApp } from "@khizana/mini-app-fixture";
import { HOST_LIMITS } from "@khizana/shared/host";
import { z } from "zod";
import { leakedNames } from "../modules/jobs/testing/job-run-fixtures";
import {
  DEFAULT_GRANT,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "fixture";
const apps = [fixtureMiniApp];
const FILE_GRANT: readonly HostPermission[] = [...DEFAULT_GRANT, "files.write"];
const MINUTE_MS = 60_000;
const TEXT = new TextEncoder().encode("hello");

const uploaded = z.object({ id: z.string() });
const runs = z.object({
  data: z.array(
    z.object({
      app: z.string().nullable(),
      kind: z.string(),
      name: z.string(),
      status: z.string(),
      reason: z.null(),
    }),
  ),
});

async function uploadStaged(h: HostHarness): Promise<string> {
  const installed = await install(h, h.ws.a, APP, { grant: FILE_GRANT });
  expect(installed.status).toBe(201);
  const response = await h.fetch(
    workspacePath(h.ws.a, `/files?app=${APP}&name=note.txt`),
    {
      method: "POST",
      headers: { "content-type": "text/plain", "content-length": String(TEXT.byteLength) },
      body: TEXT,
    },
    h.users.editor,
  );
  expect(response.status).toBe(201);
  return uploaded.parse(await response.json()).id;
}

async function purgeRuns(h: HostHarness) {
  const listed = await h.call("GET", workspacePath(h.ws.a, "/job_runs"), { as: h.users.owner });
  expect(leakedNames(listed.body)).toEqual([]);
  return runs.parse(listed.body).data.filter((run) => run.kind === "system_task");
}

describe("a staged file's lifecycle on Postgres", () => {
  test("deleting it answers 204, and its purge run succeeds and removes the bytes", async () => {
    await withHost({ apps }, async (h) => {
      const fileId = await uploadStaged(h);
      expect(h.objects.keys()).toHaveLength(1);

      const deleted = await h.call("DELETE", workspacePath(h.ws.a, `/files/${fileId}`), {
        as: h.users.editor,
      });

      expect(deleted.status).toBe(204);
      expect(h.objects.keys()).toEqual([]);
      expect(await purgeRuns(h)).toEqual([
        {
          app: null,
          kind: "system_task",
          name: "File clean-up",
          status: "succeeded",
          reason: null,
        },
      ]);
    });
  });

  test("the tick sweeps one left staged too long, and purges it", async () => {
    await withHost({ apps }, async (h) => {
      await uploadStaged(h);
      const expired = new Date(Date.now() + HOST_LIMITS.fileStagedTtlMs + MINUTE_MS);

      await h.host().durable.runtimeFor("in_process").tick(expired);

      expect(h.objects.keys()).toEqual([]);
      expect(await purgeRuns(h)).toEqual([
        {
          app: null,
          kind: "system_task",
          name: "File clean-up",
          status: "succeeded",
          reason: null,
        },
      ]);
    });
  });
});
