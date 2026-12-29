import { EmailRejectedError, EmailSendError } from "../../outbound-mail/application/email-errors";
import type { EmailPort, SendEmailInput } from "../../outbound-mail/application/email-port";
import type { ChannelProvider } from "../core/channel-sender.contract";

const SERVICE_UNAVAILABLE = 503;
const FAILURES = { none: "none", reject: "reject", fail: "fail" } as const;
type Failure = (typeof FAILURES)[keyof typeof FAILURES];

export interface RecordingEmail extends ChannelProvider {
  readonly port: EmailPort;
  readonly sent: readonly SendEmailInput[];
}

/** An email provider that records what it would send and can be told to refuse or fail. */
export function createRecordingEmail(): RecordingEmail {
  const sent: SendEmailInput[] = [];
  let next: Failure = FAILURES.none;
  return {
    port: {
      async send(input) {
        const failure = next;
        next = FAILURES.none;
        if (failure === FAILURES.reject) throw new EmailRejectedError(input.to);
        if (failure === FAILURES.fail) throw new EmailSendError(SERVICE_UNAVAILABLE);
        sent.push(input);
        const accepted = [input.to, input.cc ?? [], input.bcc ?? []].flat();
        return { messageId: null, accepted, rejected: [] };
      },
    },
    get sent() {
      return [...sent];
    },
    get delivered() {
      return sent.length;
    },
    rejectNext() {
      next = FAILURES.reject;
    },
    failNext() {
      next = FAILURES.fail;
    },
  };
}
