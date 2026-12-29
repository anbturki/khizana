import { describe, expect, test } from "bun:test";
import { FIXTURE_ENTRY, installationOf } from "@/test/catalog-fixtures";
import { CATALOG_STATES, catalogItems, catalogState } from "./catalog-filter";

const KEEP = { ...FIXTURE_ENTRY, app: "keep", name: "Keep", description: "Capture notes." };
const WALLET = { ...FIXTURE_ENTRY, app: "wallet", name: "Wallet", description: "Money." };
const WIKI = { ...FIXTURE_ENTRY, app: "wiki", name: "Wiki", description: "Pages." };
const ENTRIES = [KEEP, WALLET, WIKI];
const INSTALLATIONS = [
  installationOf("keep", "Keep"),
  installationOf("wallet", "Wallet", { status: "needs_consent", shown: false }),
  installationOf("wiki", "Wiki", { status: "uninstalled", shown: false }),
];

const apps = (filter: Parameters<typeof catalogItems>[2], text = "") =>
  catalogItems(ENTRIES, INSTALLATIONS, filter, text).map(({ entry }) => entry.app);

describe("catalog filter", () => {
  test("each app is available, installed or waiting for access", () => {
    expect(catalogState(undefined)).toBe(CATALOG_STATES.available);
    expect(catalogState(INSTALLATIONS[2])).toBe(CATALOG_STATES.available);
    expect(catalogState(INSTALLATIONS[0])).toBe(CATALOG_STATES.installed);
    expect(catalogState(INSTALLATIONS[1])).toBe(CATALOG_STATES.needsAccess);
  });

  test("a chip narrows the list to its state; All keeps catalog order", () => {
    expect(apps("all")).toEqual(["keep", "wallet", "wiki"]);
    expect(apps("available")).toEqual(["wiki"]);
    expect(apps("installed")).toEqual(["keep"]);
    expect(apps("needs_access")).toEqual(["wallet"]);
  });

  test("text matches the name or description, ignoring case", () => {
    expect(apps("all", "MONEY")).toEqual(["wallet"]);
    expect(apps("installed", "wallet")).toEqual([]);
  });
});
