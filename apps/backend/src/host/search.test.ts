import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { fixtureMiniApp } from "@khizana/mini-app-fixture";
import { z } from "zod";
import { type HostHarness, install, withHost, workspacePath } from "./testing/host-harness";

const APP = "fixture";
const apps = [fixtureMiniApp];
const GRANT: readonly HostPermission[] = ["references.read", "search.write"];

const hitsSchema = z.object({
  data: z.array(
    z.object({
      uri: z.string(),
      snippet: z.string(),
      card: z.object({ title: z.string() }),
    }),
  ),
});

function indexProbe(
  h: HostHarness,
  workspaceId: string,
  as: string,
  probeId: string,
  body: string,
) {
  return h.call("POST", workspacePath(workspaceId, `/apps/${APP}/probes/${probeId}/index`), {
    as,
    body: { title: "Stored title", body },
  });
}

function search(h: HostHarness, workspaceId: string, as: string, q: string) {
  const query = new URLSearchParams({ q });
  return h.call("GET", workspacePath(workspaceId, `/search?${query}`), { as });
}

describe("workspace search", () => {
  test("a hit is shown only when the owning app grants it, with its live title", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: GRANT });
      await indexProbe(h, h.ws.a, h.users.editor, "granted-1", "paper lanterns glow");
      await indexProbe(h, h.ws.a, h.users.editor, "forbidden-2", "paper lanterns glow");

      const response = await search(h, h.ws.a, h.users.viewer, "lanterns");
      expect(response.status).toBe(200);
      const hits = hitsSchema.parse(response.body).data;
      expect(hits.map((hit) => [hit.uri, hit.card.title])).toEqual([
        ["khizana:fixture/probe/granted-1", "Probe granted-1"],
      ]);
      expect(hits[0]?.snippet).toContain("lanterns");
    });
  });

  test("a hidden app still searches; an app the caller cannot open does not", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: GRANT });
      await indexProbe(h, h.ws.a, h.users.editor, "granted-1", "paper lanterns");
      await h.call("PUT", workspacePath(h.ws.a, `/installations/${APP}/choice`), {
        as: h.users.viewer,
        body: { choice: "hidden" },
      });
      expect(
        hitsSchema.parse((await search(h, h.ws.a, h.users.viewer, "lanterns")).body).data,
      ).toHaveLength(1);

      await h.call("POST", workspacePath(h.ws.a, `/installations/${APP}/disable`), {
        as: h.users.owner,
      });
      expect(
        hitsSchema.parse((await search(h, h.ws.a, h.users.owner, "lanterns")).body).data,
      ).toEqual([]);
    });
  });

  test("junk query syntax is not an error", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: GRANT });
      const response = await search(h, h.ws.a, h.users.viewer, '"unterminated -or OR (');
      expect(response.status).toBe(200);
    });
  });

  test("identical text in another workspace is never a hit", async () => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: GRANT });
      await install(h, h.ws.b, APP, { grant: GRANT });
      await indexProbe(h, h.ws.a, h.users.editor, "granted-a", "paper lanterns");
      await indexProbe(h, h.ws.b, h.users.outsider, "granted-b", "paper lanterns");

      const inA = hitsSchema.parse((await search(h, h.ws.a, h.users.viewer, "lanterns")).body);
      expect(inA.data.map((hit) => hit.uri)).toEqual(["khizana:fixture/probe/granted-a"]);
      const inB = hitsSchema.parse((await search(h, h.ws.b, h.users.outsider, "lanterns")).body);
      expect(inB.data.map((hit) => hit.uri)).toEqual(["khizana:fixture/probe/granted-b"]);
      expect((await search(h, h.ws.a, h.users.outsider, "lanterns")).status).toBe(404);
    });
  });
});
