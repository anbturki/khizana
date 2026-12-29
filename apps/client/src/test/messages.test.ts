import { describe, expect, test } from "bun:test";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

type Messages = { readonly [key: string]: string | Messages };

function keysOf(messages: Messages, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : keysOf(value, `${prefix}${key}.`),
  );
}

describe("messages", () => {
  test("Arabic has no key English lacks", () => {
    const english = new Set(keysOf(en));
    expect(keysOf(ar).filter((key) => !english.has(key))).toEqual([]);
  });
});
