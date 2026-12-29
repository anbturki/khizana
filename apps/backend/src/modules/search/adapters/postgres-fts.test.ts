import { describe, expect, test } from "bun:test";
import { database } from "@khizana/db";
import { SEARCH_LANGUAGES } from "@khizana/shared/host";
import { inRolledBackTransaction, seedWorkspaces } from "../../shared/testing/host-database";
import { describeSearchIndexContract } from "../core/search-index.contract";
import { createPostgresFtsSearchIndex, DEFAULT_MAX_CANDIDATES } from "./postgres-fts";

describeSearchIndexContract("postgres_fts", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      index: createPostgresFtsSearchIndex(exec, SEARCH_LANGUAGES),
      maxCandidates: DEFAULT_MAX_CANDIDATES,
      workspaces: () => seedWorkspaces(exec),
    }),
  ),
);

describe("postgres_fts search index", () => {
  test("refuses an empty language set", () => {
    expect(() => createPostgresFtsSearchIndex(database.db, [])).toThrow();
  });
});
