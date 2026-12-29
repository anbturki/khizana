import { describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import packageJson from "../package.json";

const RUNTIME_DEPENDENCIES = ["@khizana/host-sdk", "zod"];
const ALLOWED_IMPORTS = new Set([
  ...RUNTIME_DEPENDENCIES,
  "@anbase/logger",
  "bun:test",
  "node:fs/promises",
  "node:path",
]);
const IMPORT_SPECIFIER = /(?:\bfrom\s+|\bimport\s*\(?\s*)"([^"]+)"/g;
const SOURCE_DIR = import.meta.dir;

async function importsOf(file: string): Promise<readonly string[]> {
  const source = await Bun.file(join(SOURCE_DIR, file)).text();
  return [...source.matchAll(IMPORT_SPECIFIER)].map((match) => match[1] ?? "");
}

function isTestFile(file: string): boolean {
  return file.endsWith(".test.ts");
}

describe("fixture isolation", () => {
  test("runtime dependencies are only the host SDK and zod", () => {
    expect(Object.keys(packageJson.dependencies).sort()).toEqual(RUNTIME_DEPENDENCIES);
    expect(Object.hasOwn(packageJson, "peerDependencies")).toBe(false);
  });

  test("app sources import only the host SDK, zod and each other", async () => {
    const files = (await readdir(SOURCE_DIR)).filter(
      (file) => file.endsWith(".ts") && !isTestFile(file),
    );
    for (const file of files) {
      const external = (await importsOf(file)).filter((specifier) => !specifier.startsWith("./"));
      expect({
        file,
        external: external.filter((specifier) => !RUNTIME_DEPENDENCIES.includes(specifier)),
      }).toEqual({
        file,
        external: [],
      });
    }
  });

  test("tests import nothing from the database or the backend", async () => {
    const files = (await readdir(SOURCE_DIR)).filter(isTestFile);
    for (const file of files) {
      const external = (await importsOf(file)).filter((specifier) => !specifier.startsWith("."));
      expect({
        file,
        disallowed: external.filter((specifier) => !ALLOWED_IMPORTS.has(specifier)),
      }).toEqual({
        file,
        disallowed: [],
      });
    }
  });
});
