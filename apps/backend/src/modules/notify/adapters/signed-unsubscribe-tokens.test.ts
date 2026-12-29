import { describe, expect, test } from "bun:test";
import { signPayload } from "@anbase/auth";
import { OUTBOUND_CHANNELS } from "@khizana/shared/host";
import { testCursorKey } from "../testing/test-keys";
import {
  createSignedUnsubscribeTokens,
  UNSUBSCRIBE_TOKEN_TTL_MS,
} from "./signed-unsubscribe-tokens";

const CLAIM = { workspaceId: "ws-a", userId: "user-1", app: "fixture" } as const;

describe("signed unsubscribe tokens", () => {
  test.each(OUTBOUND_CHANNELS)("a %s token reads back with its channel", (channel) => {
    const tokens = createSignedUnsubscribeTokens({ secret: testCursorKey() });
    expect(tokens.read(tokens.issue({ ...CLAIM, channel }))).toEqual({ ...CLAIM, channel });
  });

  test("an email token in the shape issued since the first release still reads", () => {
    const secret = testCursorKey();
    const inInbox = signPayload(secret, { ...CLAIM, channel: "email" }, UNSUBSCRIBE_TOKEN_TTL_MS);
    expect(createSignedUnsubscribeTokens({ secret }).read(inInbox)).toEqual({
      ...CLAIM,
      channel: "email",
    });
  });

  test("a claim without a channel, which no release ever issued, is refused", () => {
    const secret = testCursorKey();
    const noChannel = signPayload(secret, CLAIM, UNSUBSCRIBE_TOKEN_TTL_MS);
    expect(createSignedUnsubscribeTokens({ secret }).read(noChannel)).toBeNull();
  });

  test("an unknown channel is refused", () => {
    const secret = testCursorKey();
    const token = signPayload(secret, { ...CLAIM, channel: "in_app" }, UNSUBSCRIBE_TOKEN_TTL_MS);
    expect(createSignedUnsubscribeTokens({ secret }).read(token)).toBeNull();
  });
});
