import type { OutboundChannel, SendOutcome } from "@khizana/shared/host";
import type { ChannelSender } from "./channel-sender";

const NO_ADDRESS = "no_address" satisfies SendOutcome;

/** For a channel this environment is not set up to send on: every recipient is unreachable there. */
export function createUnreachableSender(channel: OutboundChannel): ChannelSender {
  return {
    channel,
    async send() {
      return NO_ADDRESS;
    },
  };
}
