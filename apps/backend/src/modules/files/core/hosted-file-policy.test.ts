import { describe, expect, test } from "bun:test";
import { withHostedFileTypes } from "./hosted-file-policy";

const base = { acceptedTypes: async () => null };
const policy = withHostedFileTypes(base, { platform: ["image/*"] });

describe("hosted file types", () => {
  test("the host's own app gets its fixed list", async () => {
    expect(await policy.acceptedTypes("w", "platform")).toEqual(["image/*"]);
  });

  test("an app named like an object's own property asks the base policy", async () => {
    expect(await policy.acceptedTypes("w", "constructor")).toBeNull();
    expect(await policy.acceptedTypes("w", "__proto__")).toBeNull();
    expect(await policy.acceptedTypes("w", "toString")).toBeNull();
  });
});
