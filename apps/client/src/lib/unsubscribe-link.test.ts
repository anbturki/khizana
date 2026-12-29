import { describe, expect, test } from "bun:test";
import { toUnsubscribeConfirm, UNSUBSCRIBE_CONFIRM_PATH } from "./unsubscribe-link";

describe("toUnsubscribeConfirm", () => {
  test("opening the emailed link shows the confirm page with the same token", () => {
    const response = toUnsubscribeConfirm(
      new Request("http://localhost:3960/notifications/unsubscribe?token=t1"),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${UNSUBSCRIBE_CONFIRM_PATH}?token=t1`);
  });
});
