import type { Logger } from "@anbase/logger";
import { EmailRejectedError, EmailSendError } from "../../outbound-mail/application/email-errors";
import type { EmailPort } from "../../outbound-mail/application/email-port";
import {
  GATEWAY_OUTCOMES,
  type GatewayResult,
  type MailGateway,
} from "../application/mail-gateway";

const TOO_MANY_REQUESTS = 429;

/**
 * App mail through the host's email port, with the
 * sender set per call. Only the status of a failure is kept: a provider body never leaves here.
 */
export function createEmailPortGateway(email: EmailPort, logger: Logger): MailGateway {
  return {
    async send(mail): Promise<GatewayResult> {
      try {
        const result = await email.send({
          from: mail.from,
          to: [...mail.to],
          cc: [...mail.cc],
          bcc: [...mail.bcc],
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          replyTo: mail.replyTo,
          headers: { ...mail.headers },
        });
        return { outcome: GATEWAY_OUTCOMES.sent, ...result };
      } catch (error) {
        if (error instanceof EmailRejectedError) {
          const rejected = mail.to.length + mail.cc.length + mail.bcc.length;
          return { outcome: GATEWAY_OUTCOMES.allRejected, rejected };
        }
        if (error instanceof EmailSendError && error.status === TOO_MANY_REQUESTS) {
          return { outcome: GATEWAY_OUTCOMES.quota };
        }
        const status = error instanceof EmailSendError ? error.status : null;
        logger.warn({ status }, "app mail send failed");
        return { outcome: GATEWAY_OUTCOMES.failed, status };
      }
    },
  };
}
