import type { Logger } from "@anbase/logger";
import {
  allRecipients,
  assertEmailBody,
  type EmailPort,
  type SendEmailInput,
  type SendEmailResult,
} from "../application/email-port";

export function loggingEmailAdapter(logger: Logger): EmailPort {
  return {
    async send(input: SendEmailInput): Promise<SendEmailResult> {
      assertEmailBody(input);
      const { to, cc, bcc, subject } = input;
      logger.info({ to, cc, bcc, subject }, "email.send (logging adapter, not sent)");
      return { messageId: null, accepted: allRecipients(input), rejected: [] };
    },
  };
}
