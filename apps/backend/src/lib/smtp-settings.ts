import { blankAsUnset, loadEnv } from "@anbase/env";
import { SMTP_SECURITIES } from "@khizana/settings";
import { z } from "zod";
import type { SmtpEmailConfig } from "../modules/outbound-mail/adapters/smtp";

const DEFAULT_SMTP_PORT = 587;

const smtpEnvSchema = z.object({
  EMAIL_FROM_ADDRESS: z.string().default(""),
  EMAIL_FROM_NAME: z.string().default(""),
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: blankAsUnset(z.coerce.number().int().positive()),
  SMTP_SECURITY: blankAsUnset(z.enum(SMTP_SECURITIES)),
  SMTP_USER: blankAsUnset(z.string()),
  SMTP_PASSWORD: blankAsUnset(z.string()),
});

export function smtpConfigFromEnv(env: Record<string, string | undefined>): SmtpEmailConfig {
  const parsed = loadEnv(smtpEnvSchema, env);
  return {
    fromAddress: parsed.EMAIL_FROM_ADDRESS,
    fromName: parsed.EMAIL_FROM_NAME,
    host: parsed.SMTP_HOST,
    port: parsed.SMTP_PORT ?? DEFAULT_SMTP_PORT,
    security: parsed.SMTP_SECURITY ?? "starttls",
    user: parsed.SMTP_USER,
    password: parsed.SMTP_PASSWORD,
  };
}
