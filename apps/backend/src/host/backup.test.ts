import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { fixtureMiniApp } from "@khizana/mini-app-fixture";
import { z } from "zod";
import { createS3BackupTarget } from "../modules/backup/adapters/s3-target";
import {
  createMemoryObjectStore,
  type MemoryObjectStore,
} from "../modules/shared/testing/memory-object-store";
import {
  DEFAULT_GRANT,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "fixture";
const FILE_GRANT: readonly HostPermission[] = [...DEFAULT_GRANT, "files.write"];
const UPLOAD = new TextEncoder().encode("receipt");
const SLOT = new Date("2026-11-20T03:00:00.000Z");

const accepted = z.object({ runId: z.string() });
const uploaded = z.object({ id: z.string() });
const backups = z.object({
  data: z.array(
    z.object({
      runId: z.string(),
      date: z.string(),
      target: z.string(),
      status: z.string(),
      location: z.string(),
    }),
  ),
});
const runs = z.object({ data: z.array(z.object({ name: z.string(), status: z.string() })) });

function withBackups(work: (h: HostHarness, bucket: MemoryObjectStore) => Promise<void>) {
  const bucket = createMemoryObjectStore();
  const backup = { targets: [createS3BackupTarget(bucket)] };
  return withHost({ apps: [fixtureMiniApp], backup }, (h) => work(h, bucket));
}

async function seedSpace(h: HostHarness, workspaceId: string, as: string, name: string) {
  const space = await h.call("POST", workspacePath(workspaceId, "/spaces"), {
    as,
    body: { name, accent: "indigo" },
  });
  expect(space.status).toBe(201);
}

async function uploadFile(h: HostHarness): Promise<string> {
  expect((await install(h, h.ws.a, APP, { grant: FILE_GRANT })).status).toBe(201);
  const response = await h.fetch(
    workspacePath(h.ws.a, `/files?app=${APP}&name=receipt.txt`),
    {
      method: "POST",
      headers: { "content-type": "text/plain", "content-length": String(UPLOAD.byteLength) },
      body: UPLOAD,
    },
    h.users.editor,
  );
  expect(response.status).toBe(201);
  return uploaded.parse(await response.json()).id;
}

function text(bucket: MemoryObjectStore, key: string): string {
  return new TextDecoder().decode(bucket.bytesAt(key) ?? new Uint8Array());
}

describe("workspace backups", () => {
  test("an owner's backup lands the workspace's pages and uploads, with a snapshot, audit row and job run", async () => {
    await withBackups(async (h, bucket) => {
      await seedSpace(h, h.ws.a, h.users.editor, "Alpha notes");
      await seedSpace(h, h.ws.b, h.users.outsider, "Beta notes");
      const fileId = await uploadFile(h);

      const requested = await h.call("POST", workspacePath(h.ws.a, "/backups"), {
        as: h.users.owner,
      });

      expect(requested.status).toBe(202);
      const { runId } = accepted.parse(requested.body);
      const listed = backups.parse(
        (await h.call("GET", workspacePath(h.ws.a, "/backups"), { as: h.users.owner })).body,
      );
      expect(listed.data).toMatchObject([{ runId, target: "s3", status: "succeeded" }]);
      const date = listed.data[0]?.date ?? "";
      const prefix = listed.data[0]?.location ?? "";
      expect(prefix.startsWith(`daily/${h.ws.a}/${date}/`)).toBe(true);
      const monthly = prefix.replace(
        `daily/${h.ws.a}/${date}/`,
        `monthly/${h.ws.a}/${date.slice(0, 7)}/`,
      );
      expect(bucket.keys().every((key) => key.startsWith(prefix) || key.startsWith(monthly))).toBe(
        true,
      );
      expect(text(bucket, `${monthly}files/${fileId}`)).toBe("receipt");
      expect(text(bucket, `${prefix}files/${fileId}`)).toBe("receipt");
      const pages = text(bucket, `${prefix}data/platform/pages_markdown.json`);
      expect(pages).toContain("Alpha notes");
      expect(pages).not.toContain("Beta notes");
      expect(JSON.parse(text(bucket, `${prefix}manifest.json`))).toMatchObject({
        workspaceId: h.ws.a,
        files: [{ id: fileId, path: `files/${fileId}` }],
      });
      const created = h.audit.events.filter((event) => event.action === "backup.created");
      expect(created).toMatchObject([{ workspaceId: h.ws.a, result: "success" }]);
      const jobRuns = runs.parse(
        (await h.call("GET", workspacePath(h.ws.a, "/job_runs"), { as: h.users.owner })).body,
      );
      expect(jobRuns.data.filter((run) => run.name === "Backup")).toEqual([
        { name: "Backup", status: "succeeded" },
      ]);
    });
  });

  test("a second backup in the same month adds a daily copy and keeps the first monthly one", async () => {
    await withBackups(async (h, bucket) => {
      const path = workspacePath(h.ws.a, "/backups");

      const first = await h.call("POST", path, { as: h.users.owner });
      const second = await h.call("POST", path, { as: h.users.owner });

      expect([first.status, second.status]).toEqual([202, 202]);
      const manifests = bucket.keys().filter((key) => key.endsWith("/manifest.json"));
      expect(manifests.filter((key) => key.startsWith(`daily/${h.ws.a}/`))).toHaveLength(2);
      expect(manifests.filter((key) => key.startsWith(`monthly/${h.ws.a}/`))).toHaveLength(1);
    });
  });

  test("only the workspace's own owners can ask for or list its backups", async () => {
    await withBackups(async (h, bucket) => {
      const path = workspacePath(h.ws.a, "/backups");

      const outsider = await h.call("POST", path, { as: h.users.outsider });
      const editor = await h.call("POST", path, { as: h.users.editor });
      const outsiderList = await h.call("GET", path, { as: h.users.outsider });

      expect([outsider.status, editor.status, outsiderList.status]).toEqual([404, 403, 404]);
      expect(bucket.keys()).toEqual([]);
    });
  });

  test("the daily tick backs up every workspace once for its slot, with a monthly copy", async () => {
    await withBackups(async (h, bucket) => {
      const runtime = h.host().durable.runtimeFor("in_process");

      await runtime.tick(SLOT);
      await runtime.tick(new Date(SLOT.getTime() + 60_000));

      const manifests = bucket.keys().filter((key) => key.endsWith("/manifest.json"));
      const under = (prefix: string) => manifests.filter((key) => key.startsWith(prefix));
      for (const ws of [h.ws.a, h.ws.b]) {
        expect(under(`daily/${ws}/2026-11-20/`)).toHaveLength(1);
        expect(under(`monthly/${ws}/2026-11/`)).toHaveLength(1);
      }
      const listed = backups.parse(
        (await h.call("GET", workspacePath(h.ws.a, "/backups"), { as: h.users.owner })).body,
      );
      expect(listed.data).toHaveLength(1);
    });
  });
});
