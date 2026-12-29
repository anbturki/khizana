import { describe, expect, test } from "bun:test";
import type { ChannelSender, OutboundMessage, Recipient } from "./channel-sender";

export interface ChannelProvider {
  /** The next send is refused for good, such as a bounced address. */
  rejectNext(): void;
  /** The next send fails in a way worth retrying. */
  failNext(): void;
  readonly delivered: number;
}

export interface ChannelSenderHarness {
  readonly sender: ChannelSender;
  readonly provider: ChannelProvider;
  /** Has an address on the sender's channel. */
  readonly reachable: Recipient;
  /** Has none. */
  readonly unreachable: Recipient;
}

export const CONTRACT_MESSAGE: OutboundMessage = {
  workspaceId: "00000000-0000-4000-8000-0000000000aa",
  notificationId: "00000000-0000-4000-8000-000000000001",
  appName: "Fixture",
  title: "Your report is ready",
  body: "It covers last week.",
  openUrl: "https://khizana.test/",
  unsubscribeUrl: "https://khizana.test/notifications/unsubscribe?token=t",
};

export function describeChannelSenderContract(name: string, build: () => ChannelSenderHarness) {
  describe(`${name} channel sender contract`, () => {
    test("a recipient with an address is sent the message", async () => {
      const { sender, provider, reachable } = build();
      expect(await sender.send(CONTRACT_MESSAGE, reachable)).toBe("sent");
      expect(provider.delivered).toBe(1);
    });

    test("a recipient with no address on the channel is no_address, and nothing is sent", async () => {
      const { sender, provider, unreachable } = build();
      expect(await sender.send(CONTRACT_MESSAGE, unreachable)).toBe("no_address");
      expect(provider.delivered).toBe(0);
    });

    test("a permanent refusal is rejected, not an error", async () => {
      const { sender, provider, reachable } = build();
      provider.rejectNext();
      expect(await sender.send(CONTRACT_MESSAGE, reachable)).toBe("rejected");
    });

    test("a transient failure throws, so the run is retried", async () => {
      const { sender, provider, reachable } = build();
      provider.failNext();
      await expect(sender.send(CONTRACT_MESSAGE, reachable)).rejects.toThrow();
    });
  });
}
