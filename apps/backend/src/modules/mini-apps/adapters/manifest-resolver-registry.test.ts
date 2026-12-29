import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { HOST_SDK_VERSION } from "@khizana/host-sdk";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { createManifestResolverRegistry } from "./manifest-resolver-registry";
import { createStaticCatalog } from "./static-catalog";

const infrastructure = {
  logger: createLogger({ name: "registry-test", level: "silent" }),
  clock: () => new Date(0),
};
const catalog = createStaticCatalog(
  [createFixtureMiniApp(), createFixtureMiniApp({ id: "fixture-b", pingCommand: "ping_b" })],
  infrastructure,
  HOST_SDK_VERSION,
);
const registry = createManifestResolverRegistry(catalog);

describe("manifest resolver registry", () => {
  test("symmetric kinds are the host's plus every app's", () => {
    expect(registry.symmetricLinkKinds()).toEqual(["related", "fixture.pairs", "fixture-b.pairs"]);
  });

  test("host kinds link anything; app kinds carry their selectors", () => {
    expect(registry.linkKind("parent")).toMatchObject({
      acyclic: true,
      maxOutgoing: 1,
      from: null,
    });
    expect(registry.linkKind("fixture.pairs")).toMatchObject({
      symmetric: true,
      from: ["fixture/probe"],
      to: ["fixture/probe"],
    });
    expect(registry.linkKind("fixture.unknown")).toBeNull();
  });

  test("a pasted path is matched to the app whose pattern fits", () => {
    expect(registry.matchingApps("/apps/fixture-b/probes/granted-1")).toEqual(["fixture-b"]);
    expect(registry.matchingApps("/elsewhere")).toEqual([]);
  });

  test("an app outside the catalog has no resolver, kinds or capabilities", () => {
    expect(registry.resolverFor("ghost")).toBeNull();
    expect(registry.resourceKind("ghost", "probe")).toBeNull();
    expect([...registry.capabilities("ghost")]).toEqual([]);
  });
});

describe("static catalog", () => {
  test("an invalid catalog stops the host from starting", () => {
    const twice = [createFixtureMiniApp(), createFixtureMiniApp()];
    expect(() => createStaticCatalog(twice, infrastructure, HOST_SDK_VERSION)).toThrow(
      "the mini-app catalog is invalid",
    );
  });
});
