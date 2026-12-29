import { describe, expect, test } from "bun:test";
import { createRandomLinkCodes } from "./random-link-codes";

const SAMPLES = 1_000;
const DEEP_LINK_PARAM = /^[A-Za-z0-9_-]{1,64}$/;
// sha256("abc"), FIPS 180-2 appendix B.1.
const ABC_SHA256 = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

describe("random link codes", () => {
  const codes = createRandomLinkCodes();

  test("every code fits a deep-link parameter, is well formed and is distinct", () => {
    const issued = Array.from({ length: SAMPLES }, () => codes.generate());
    for (const code of issued) {
      expect(code).toMatch(DEEP_LINK_PARAM);
      expect(codes.isWellFormed(code)).toBe(true);
    }
    expect(new Set(issued).size).toBe(SAMPLES);
  });

  test("the digest is the hex SHA-256 of the code", async () => {
    expect(await codes.digest("abc")).toBe(ABC_SHA256);
  });

  test.each([
    "",
    "short",
    "A".repeat(23),
    `${"A".repeat(21)}=`,
    `${"A".repeat(21)}+`,
    `${"A".repeat(21)}/`,
    `${"A".repeat(21)}\n`,
  ])("%p is not well formed", (code) => {
    expect(codes.isWellFormed(code)).toBe(false);
  });
});
