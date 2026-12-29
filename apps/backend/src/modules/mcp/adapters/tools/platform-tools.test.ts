import { describe, expect, mock, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import { HOST_LIMITS, type ResourceRef } from "@khizana/shared/host";
import type { ActivityUseCases } from "../../../audit/core/activity-use-cases";
import type { InstallationUseCases } from "../../../mini-apps/core/installation-use-cases";
import type { ReferenceUseCases } from "../../../references/core/use-cases";
import type { SearchUseCases } from "../../../search/core/use-cases";
import { MCP_CALL_OUTCOMES } from "../../core/server-port";
import { errorMessageOf, outputOf, toolGateway } from "../../testing/tool-gateway";
import { createPlatformTools, PLATFORM_TOOL_NAMES } from "./platform-tools";

const limits = HOST_LIMITS;
const PROBE: ResourceRef = { app: "fixture", kind: "probe", id: "granted-1" };

function unused(): never {
  throw new Error("not used in this test");
}

function fakeDeps() {
  return {
    search: { searchWorkspace: mock<SearchUseCases["searchWorkspace"]>(async () => []) },
    references: {
      resolveRefs: mock<ReferenceUseCases["resolveRefs"]>(async () => unused()),
      listLinks: mock<ReferenceUseCases["listLinks"]>(async () => unused()),
      createLink: mock<ReferenceUseCases["createLink"]>(async () => unused()),
      deleteLink: mock<ReferenceUseCases["deleteLink"]>(async () => undefined),
      matchReference: mock<ReferenceUseCases["matchReference"]>(async () => PROBE),
    },
    installations: {
      listInstallations: mock<InstallationUseCases["listInstallations"]>(async () => []),
    },
    activity: { listActivity: mock<ActivityUseCases["listActivity"]>(async () => unused()) },
    limits,
  };
}

function gatewayFor(deps = fakeDeps(), role: "editor" | "viewer" = "editor") {
  return toolGateway(createPlatformTools(deps), { role });
}

describe("platform_search filters", () => {
  test("tags and the updated window reach the use case, times as dates", async () => {
    const deps = fakeDeps();
    const args = {
      query: "receipt",
      tags: ["tax"],
      updatedAfter: "2026-09-01T00:00:00+08:00",
      updatedBefore: "2026-09-30T00:00:00Z",
    };
    await gatewayFor(deps).call(PLATFORM_TOOL_NAMES.search, args);
    expect(deps.search.searchWorkspace.mock.calls[0]?.[1]).toEqual({
      text: "receipt",
      tags: ["tax"],
      updatedAfter: new Date(args.updatedAfter),
      updatedBefore: new Date(args.updatedBefore),
    });
  });

  test("a time that is not ISO 8601 is refused before the use case", async () => {
    const deps = fakeDeps();
    const outcome = await gatewayFor(deps).call(PLATFORM_TOOL_NAMES.search, {
      query: "receipt",
      updatedAfter: "last week",
    });
    expect(errorMessageOf(outcome)).toContain("updatedAfter");
    expect(deps.search.searchWorkspace).not.toHaveBeenCalled();
  });
});

describe("platform_delete_link", () => {
  test("is destructive, needs confirm: true, and passes the link id", async () => {
    const deps = fakeDeps();
    const gateway = gatewayFor(deps);
    const listed = (await gateway.listed()).find((t) => t.name === PLATFORM_TOOL_NAMES.deleteLink);
    expect(listed?.annotations).toMatchObject({ destructiveHint: true, readOnlyHint: false });

    const unconfirmed = await gateway.call(PLATFORM_TOOL_NAMES.deleteLink, { linkId: "l-1" });
    expect(errorMessageOf(unconfirmed)).toContain("confirm");
    expect(deps.references.deleteLink).not.toHaveBeenCalled();

    const args = { linkId: "l-1", confirm: true };
    expect(outputOf(await gateway.call(PLATFORM_TOOL_NAMES.deleteLink, args))).toEqual({
      linkId: "l-1",
      deleted: true,
    });
    expect(deps.references.deleteLink.mock.calls[0]?.[1]).toEqual({ linkId: "l-1" });
  });

  test("a viewer is never offered it", async () => {
    const deps = fakeDeps();
    const gateway = gatewayFor(deps, "viewer");
    const args = { linkId: "l-1", confirm: true };
    const outcome = await gateway.call(PLATFORM_TOOL_NAMES.deleteLink, args);
    expect(outcome.kind).toBe(MCP_CALL_OUTCOMES.unknownTool);
    expect(deps.references.deleteLink).not.toHaveBeenCalled();
  });

  test("another workspace's link is not found, as the use case says", async () => {
    const deps = fakeDeps();
    deps.references.deleteLink.mockImplementation(async () => {
      throw new NotFoundError();
    });
    const args = { linkId: "l-elsewhere", confirm: true };
    expect(
      errorMessageOf(await gatewayFor(deps).call(PLATFORM_TOOL_NAMES.deleteLink, args)),
    ).toMatch(/not found/i);
  });
});

describe("platform_match_ref", () => {
  test("returns the reference URI and links it; nothing matched is null", async () => {
    const deps = fakeDeps();
    const gateway = gatewayFor(deps);
    const text = "/apps/fixture/probes/granted-1";
    const found = await gateway.call(PLATFORM_TOOL_NAMES.matchRef, { text });
    expect(outputOf(found)).toEqual({ uri: "khizana:fixture/probe/granted-1" });
    expect(deps.references.matchReference.mock.calls[0]?.[1]).toEqual({ input: text });

    deps.references.matchReference.mockImplementation(async () => null);
    const none = await gateway.call(PLATFORM_TOOL_NAMES.matchRef, { text: "nothing" });
    expect(outputOf(none)).toEqual({ uri: null });
  });
});
