import { describe, expect, test } from "bun:test";
import {
  isOverlayOpen,
  OVERLAY_PARAMS,
  readAppParam,
  readTextParam,
  SEARCH_TEXT_MAX_CHARS,
  swapParam,
  withoutParam,
  withParam,
} from "./overlay-url";

const params = (query: string) => new URLSearchParams(query);

describe("overlay url", () => {
  test("an app id is read only when it looks like one", () => {
    expect(readAppParam(params("?review=fixture"), OVERLAY_PARAMS.review)).toBe("fixture");
    expect(readAppParam(params("?review="), OVERLAY_PARAMS.review)).toBeNull();
    expect(readAppParam(params("?review=..%2Fetc"), OVERLAY_PARAMS.review)).toBeNull();
    expect(readAppParam(params("?review=<script>"), OVERLAY_PARAMS.review)).toBeNull();
    expect(readAppParam(params(""), OVERLAY_PARAMS.review)).toBeNull();
  });

  test("a bare parameter opens its overlay with no value", () => {
    expect(isOverlayOpen(params("?add-apps"), OVERLAY_PARAMS.addApps)).toBe(true);
    expect(isOverlayOpen(params("?other=1"), OVERLAY_PARAMS.addApps)).toBe(false);
  });

  test("search text is kept as typed but never past the api's limit", () => {
    expect(readTextParam(params("?search=wor"), OVERLAY_PARAMS.search)).toBe("wor");
    expect(readTextParam(params("?search"), OVERLAY_PARAMS.search)).toBe("");
    const long = "a".repeat(SEARCH_TEXT_MAX_CHARS + 10);
    expect(readTextParam(params(`?search=${long}`), OVERLAY_PARAMS.search)).toHaveLength(
      SEARCH_TEXT_MAX_CHARS,
    );
  });

  test("setting and removing one parameter keeps every other one", () => {
    const opened = withParam("?lang=ar&app=x", OVERLAY_PARAMS.search, "a b");
    expect(opened).toBe("?lang=ar&app=x&search=a+b");
    expect(withoutParam(opened, OVERLAY_PARAMS.search)).toBe("?lang=ar&app=x");
    expect(withoutParam("?search=x", OVERLAY_PARAMS.search)).toBe("");
  });

  test("swapping closes one overlay and opens the next", () => {
    expect(swapParam("?search=wo&x=1", OVERLAY_PARAMS.search, OVERLAY_PARAMS.addApps, "work")).toBe(
      "?x=1&add-apps=work",
    );
  });
});
