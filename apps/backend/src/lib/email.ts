import { blankAsUnset, loadEnv } from "@anbase/env";
import { createLogger } from "@anbase/logger";
import { EMAIL_PROVIDERS } from "@khizana/settings";
import { config } from "@khizana/shared/config";
import { HOST_ENV_KEYS } from "@khizana/shared/host";
import { z } from "zod";
import { createEmailPort, type EmailConfig } from "../modules/outbound-mail/adapters";
import { smtpConfigFromEnv } from "./smtp-settings";

const MAILPIT_TAG = "khizana";

const env = loadEnv(
  z.object({
    EMAIL_PROVIDER: blankAsUnset(z.enum(EMAIL_PROVIDERS)),
    [HOST_ENV_KEYS.emailFromAddress]: z.string().default(""),
    EMAIL_FROM_NAME: z.string().default(""),
    MAILPIT_URL: z.url().default("http://localhost:8025"),
  }),
);

const provider = env.EMAIL_PROVIDER ?? "logging";
const logger = createLogger({ name: "email", level: config.log.level });
const sender = { fromAddress: env[HOST_ENV_KEYS.emailFromAddress], fromName: env.EMAIL_FROM_NAME };

function emailConfig(): EmailConfig {
  switch (provider) {
    case "logging":
      return { provider };
    case "smtp":
      return { provider, config: smtpConfigFromEnv(process.env) };
    case "mailpit":
      return { provider, config: { ...sender, baseUrl: env.MAILPIT_URL, tags: [MAILPIT_TAG] } };
  }
}

/** False when mail is only written to the log, so nobody can be asked to read one. */
export const emailDelivers = provider !== "logging";

export const email = createEmailPort(emailConfig(), logger);
