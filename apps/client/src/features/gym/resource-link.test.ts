import { describe, expect, test } from "bun:test";
import { addLink, readLink } from "./resource-link";

describe("resource link", () => {
  test("accepts a titled http or https link, trimmed", () => {
    expect(readLink(" Form guide ", " https://example.com/v ")).toEqual({
      title: "Form guide",
      url: "https://example.com/v",
    });
    expect(readLink("Notes", "http://example.com")?.url).toBe("http://example.com");
  });

  test("refuses a missing title, a non-web scheme or text that is not a link", () => {
    expect(readLink("", "https://example.com")).toBeNull();
    expect(readLink("x", "javascript:alert(1)")).toBeNull();
    expect(readLink("x", "ftp://example.com/file")).toBeNull();
    expect(readLink("x", "not a link")).toBeNull();
  });

  test("a link already in the list is not added twice", () => {
    const link = { title: "Guide", url: "https://example.com" };
    expect(addLink([link], { title: "Again", url: "https://example.com" })).toEqual([link]);
    expect(addLink([], link)).toEqual([link]);
  });
});
