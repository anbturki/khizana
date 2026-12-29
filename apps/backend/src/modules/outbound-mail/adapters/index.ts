import type { Logger } from "@anbase/logger";
import type { EmailPort } from "../application/email-port";
import { loggingEmailAdapter } from "./logging";
import { type MailpitEmailConfig, mailpitEmailAdapter } from "./mailpit";
import { type SmtpEmailConfig, smtpEmailAdapter } from "./smtp";

export { EMAIL_PROVIDERS, type EmailProvider } from "@khizana/settings";

export type EmailConfig =
  | { provider: "logging" }
  | { provider: "mailpit"; config: MailpitEmailConfig }
  | { provider: "smtp"; config: SmtpEmailConfig };

export function createEmailPort(config: EmailConfig, logger: Logger): EmailPort {
  switch (config.provider) {
    case "logging":
      return loggingEmailAdapter(logger);
    case "mailpit":
      return mailpitEmailAdapter(config.config);
    case "smtp":
      return smtpEmailAdapter(config.config);
  }
}
