import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { HOST_SDK_VERSION } from "@khizana/host-sdk";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { createStaticCatalog } from "../../mini-apps/adapters/static-catalog";
import { createManifestReminderCatalog } from "./manifest-reminder-catalog";

const reminder = { key: "daily", label: "Daily", defaultTimeOfDay: "09:00" };
const catalog = createStaticCatalog(
  [
    createFixtureMiniApp({ id: "practice", reminders: [reminder], optional: ["reminders.write"] }),
    createFixtureMiniApp({ id: "plain", pingCommand: "ping_plain" }),
  ],
  {
    logger: createLogger({ name: "reminder-catalog-test", level: "silent" }),
    clock: () => new Date(0),
  },
  HOST_SDK_VERSION,
);

describe("manifest reminder catalog", () => {
  test("returns what the listed apps declare, tagged with the app", async () => {
    const declared = await createManifestReminderCatalog(catalog).declaredFor([
      "practice",
      "plain",
      "gone",
    ]);
    expect(declared).toEqual([{ app: "practice", ...reminder }]);
  });
});
