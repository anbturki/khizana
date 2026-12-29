import { describe, expect, test } from "bun:test";
import { runWithDatabase } from "@khizana/db";
import { sql } from "drizzle-orm";
import { createDrizzleInstallationRepository } from "../mini-apps/adapters/drizzle-installations";
import { createPostgresFtsSearchIndex } from "../search/adapters/postgres-fts";
import { inRolledBackTransaction, seedWorkspaces } from "./testing/host-database";

const GRANTED_AT = new Date("2026-09-24T10:00:00.000Z");

// Worker requests connect with fetch_types off: postgres.js then returns a raw array as its text
// form, and only drizzle's column mapping turns it back into an array.
describe("host tables on a Worker request connection", () => {
  test("array columns round-trip and filter", async () => {
    await runWithDatabase(() =>
      inRolledBackTransaction(async (exec) => {
        const [raw] = await exec.execute(sql`select '{a}'::text[] as value`);
        expect(raw?.value).toBe("{a}");

        const { a } = await seedWorkspaces(exec);
        const installed = await createDrizzleInstallationRepository(exec).insert({
          workspaceId: a,
          app: "fixture",
          status: "installed",
          audience: "all_members",
          activationPolicy: "opt_in",
          settings: {},
          grantedPermissions: ["references.read", "search.write"],
          grantedForVersion: "1.0.0",
          grantedBy: "user-1",
          grantedAt: GRANTED_AT,
          installedVersion: "1.0.0",
          installedBy: "user-1",
          statusChangedAt: GRANTED_AT,
        });
        expect(installed.grantedPermissions).toEqual(["references.read", "search.write"]);

        const index = createPostgresFtsSearchIndex(exec, ["english"]);
        await index.upsert({
          workspaceId: a,
          app: "fixture",
          kind: "probe",
          resourceId: "r-1",
          title: "Lanterns",
          body: "paper lanterns",
          tags: ["home", "weekend"],
          language: "english",
          resourceUpdatedAt: GRANTED_AT,
        });
        const hits = await index.query({
          workspaceId: a,
          text: "lanterns",
          apps: ["fixture"],
          tags: ["weekend"],
          limit: 5,
        });
        expect(hits.map((hit) => hit.ref.id)).toEqual(["r-1"]);
      }),
    );
  });
});
