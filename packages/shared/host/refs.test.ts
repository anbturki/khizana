import { describe, expect, test } from "bun:test";
import {
  formatRef,
  HOST_LINK_KIND_TRAITS,
  HOST_LINK_KINDS,
  type HostLinkKind,
  isLinkKind,
  parseRef,
  REF_URI_SCHEME,
  type ResourceRef,
  SYMMETRIC_LINK_KINDS,
} from "./refs";

const PROBE: ResourceRef = { app: "fixture", kind: "probe", id: "granted-1" };

describe("formatRef", () => {
  test("writes the scheme, app, kind and id", () => {
    expect(formatRef(PROBE)).toBe(`${REF_URI_SCHEME}:fixture/probe/granted-1`);
  });

  test("percent-encodes an id carrying separators", () => {
    expect(formatRef({ ...PROBE, id: "a/b?c d" })).toBe(
      `${REF_URI_SCHEME}:fixture/probe/a%2Fb%3Fc%20d`,
    );
  });

  test("adds the version as a query parameter", () => {
    expect(formatRef({ ...PROBE, version: "v2" })).toBe(
      `${REF_URI_SCHEME}:fixture/probe/granted-1?version=v2`,
    );
  });
});

describe("parseRef", () => {
  const roundTrips: ResourceRef[] = [
    PROBE,
    { ...PROBE, id: "a/b?c d%" },
    { ...PROBE, id: "Mixed-Case" },
    { ...PROBE, version: "2026-09-24 draft+1" },
  ];

  test.each(roundTrips)("round-trips %o", (ref) => {
    expect(parseRef(formatRef(ref))).toEqual(ref);
  });

  test("compares the scheme case-insensitively and keeps the id case", () => {
    expect(parseRef("Khizana:fixture/probe/ABC")).toEqual({ ...PROBE, id: "ABC" });
  });

  const rejected = [
    "urn:khizana:fixture/probe/1",
    "https://khizana.example.test/fixture/probe/1",
    "khizana",
    "khizana:fixture/probe",
    "khizana:fixture/probe/1/extra",
    "khizana:fixture//1",
    "khizana:/probe/1",
    "khizana:fixture/probe/%E0%A4%A",
    "khizana:fixture/probe/1?version=",
    "khizana:fixture/probe/1?other=2",
    "khizana:fixture/probe/1?version=1&version=2",
    "khizana:fixture/probe/1?version=1?x",
  ];

  test.each(rejected)("rejects %s", (uri) => {
    expect(parseRef(uri)).toBeNull();
  });
});

describe("SYMMETRIC_LINK_KINDS", () => {
  test("lists exactly the host kinds whose traits are symmetric", () => {
    const symmetric: readonly HostLinkKind[] = SYMMETRIC_LINK_KINDS;
    const fromTraits = HOST_LINK_KINDS.filter((kind) => HOST_LINK_KIND_TRAITS[kind].symmetric);
    expect(fromTraits).toEqual([...symmetric]);
  });
});

describe("isLinkKind", () => {
  test.each(["related", "fixture.pairs"])("accepts %s", (kind) => {
    expect(isLinkKind(kind)).toBe(true);
  });

  test.each(["", "relates", ".pairs", "fixture.", "fixture"])("rejects %p", (kind) => {
    expect(isLinkKind(kind)).toBe(false);
  });
});
