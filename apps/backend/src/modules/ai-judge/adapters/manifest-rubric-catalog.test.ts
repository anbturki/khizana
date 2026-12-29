import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { HOST_SDK_VERSION } from "@khizana/host-sdk";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { createStaticCatalog } from "../../mini-apps/adapters/static-catalog";
import { createManifestRubricCatalog } from "./manifest-rubric-catalog";

const rubric = {
  id: "reply_structure",
  instructions: "Judge the structure.",
  criteria: [{ id: "acknowledge", description: "Acknowledges first." }],
};
const catalog = createStaticCatalog(
  [
    createFixtureMiniApp({ id: "practice", rubrics: [rubric], optional: ["ai.judge"] }),
    createFixtureMiniApp({ id: "plain", pingCommand: "ping_plain" }),
  ],
  {
    logger: createLogger({ name: "rubric-catalog-test", level: "silent" }),
    clock: () => new Date(0),
  },
  HOST_SDK_VERSION,
);

describe("manifest rubric catalog", () => {
  const rubrics = createManifestRubricCatalog(catalog);

  test("finds a declared rubric by app and id", () => {
    expect(rubrics.find("practice", "reply_structure")).toEqual(rubric);
  });

  test("an unknown app, app without rubrics, or unknown id is null", () => {
    expect(rubrics.find("gone", "reply_structure")).toBeNull();
    expect(rubrics.find("plain", "reply_structure")).toBeNull();
    expect(rubrics.find("practice", "other")).toBeNull();
  });
});
