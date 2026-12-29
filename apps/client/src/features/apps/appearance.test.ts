import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { MINI_APP_ACCENTS } from "@khizana/shared/host";
import { Dumbbell, Wallet } from "lucide-react";
import { APP_COVERS, APP_TONES, appCover, appIcon, appTone, FALLBACK_APP_ICON } from "./appearance";

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");

describe("app appearance", () => {
  test("a known icon name maps to its glyph", () => {
    expect(appIcon("wallet")).toBe(Wallet);
    expect(appIcon("dumbbell")).toBe(Dumbbell);
  });

  test("an unknown icon name falls back to the generic glyph", () => {
    expect(appIcon("probe")).toBe(FALLBACK_APP_ICON);
  });

  test("each accent draws with its own tint and ink", () => {
    expect(appTone("indigo")).toBe("bg-tint-indigo text-ink-indigo");
    expect(new Set(Object.values(APP_TONES)).size).toBe(MINI_APP_ACCENTS.length);
    expect(appCover("rose")).toContain("from-cover-from-rose");
    expect(new Set(Object.values(APP_COVERS)).size).toBe(MINI_APP_ACCENTS.length);
  });

  test("every accent has tint and ink tokens in light and dark, and a theme colour", () => {
    for (const accent of MINI_APP_ACCENTS) {
      for (const token of [`--tint-${accent}:`, `--ink-${accent}:`]) {
        expect(css.split(token).length - 1).toBe(2);
      }
      expect(css).toContain(`--color-tint-${accent}: var(--tint-${accent});`);
      expect(css).toContain(`--color-ink-${accent}: var(--ink-${accent});`);
      for (const token of [`--cover-from-${accent}:`, `--cover-to-${accent}:`]) {
        expect(css.split(token).length - 1).toBe(2);
      }
    }
  });
});
