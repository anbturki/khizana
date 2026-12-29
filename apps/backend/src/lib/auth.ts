import { createHash } from "node:crypto";
import { blankAsUnset, loadEnv } from "@anbase/env";
import { createLogger, type Logger } from "@anbase/logger";
import { database } from "@khizana/db";
import { config } from "@khizana/shared/config";
import { AUTH_METHODS, type AuthMethod } from "@khizana/shared/schemas";
import { pageUrl, publishedUrl } from "@khizana/shared/sent-links";
import { betterAuth, type GenericEndpointContext } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP, magicLink } from "better-auth/plugins";
import { z } from "zod";
import {
  type AuthMethodsConfig,
  type GoogleSignInConfig,
  loadAuthMethodsEnv,
} from "../host/auth-methods-env";
import { createPostgresRateLimiter } from "../modules/mcp/adapters/postgres-rate-limiter";
import { apiKeyPlugins } from "./auth-api-keys";
import { sendAuthEmail } from "./auth-email";
import { signInMethods } from "./auth-methods";
import { organizationPlugins } from "./auth-organization";
import { loadSignUpRules, maySignIn, type SignUpRules, signUpGate } from "./auth-sign-up";
import { emailDelivers } from "./email";

const DEFAULT_SESSION_DAYS = 7;
const SECONDS_PER_DAY = 86_400;

const env = loadEnv(
  z.object({
    WEB_APP_URL: z.string().default("http://localhost:3960"),
    SESSION_DAYS: blankAsUnset(z.coerce.number().int().positive()),
    TRUSTED_PROXIES: z.string().default(""),
  }),
);

// With any trusted proxy set, better-auth reads X-Forwarded-For from the right, where the nearest
// proxy writes, instead of believing the part a visitor can send.
const LOOPBACK = ["127.0.0.0/8", "::1"] as const;

function trustedProxies(): string[] {
  const listed = env.TRUSTED_PROXIES.split(",").map((address) => address.trim());
  return [...LOOPBACK, ...listed.filter((address) => address !== "")];
}

const GOOGLE_PROVIDER = AUTH_METHODS.google;

const PASSWORD_RESET_BY_CODE_PATHS = [
  "/email-otp/request-password-reset",
  "/forget-password/email-otp",
  "/email-otp/reset-password",
] as const;

export interface CreateAuthOptions {
  readonly methods: AuthMethodsConfig;
  /** Defaults to TRUSTED_ORIGINS. */
  readonly trustedOrigins?: readonly string[];
  readonly logger?: Logger;
  /** Defaults to the SIGN_UP_* settings. */
  readonly signUp?: SignUpRules;
  /** Hands a sign-in link to the caller instead of emailing it. */
  readonly deliverLink?: (link: string) => void;
}

const EMAIL_METHODS: readonly AuthMethod[] = [AUTH_METHODS.emailOtp, AUTH_METHODS.magicLink];

// Without a mail provider a code goes nowhere, so the screen never offers one. Development keeps
// them, because there the log shows that the message would have been sent.
function offeredMethods(methods: readonly AuthMethod[]): readonly AuthMethod[] {
  if (emailDelivers || !config.env.isProduction) return methods;
  return methods.filter((method) => !EMAIL_METHODS.includes(method));
}

// Counted per recipient: a visitor can change the address a request seems to come from.
const SIGN_IN_MAIL_LIMIT = { limit: 20, windowMs: 3_600_000 } as const;

function signInMailBucket(email: string): string {
  const digest = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  return `sign-in-mail:${digest}`;
}

async function isWithinMailLimit(email: string): Promise<boolean> {
  const limiter = createPostgresRateLimiter(database.db, SIGN_IN_MAIL_LIMIT);
  return (await limiter.admit(signInMailBucket(email))).allowed;
}

interface SignInMail {
  readonly rules: SignUpRules;
  readonly logger: Logger;
}

// The answer is the same either way, so the page never tells a stranger who has an account.
async function isDeliverable(
  { rules, logger }: SignInMail,
  email: string,
  context: GenericEndpointContext | undefined,
): Promise<boolean> {
  if (context === undefined) return true;
  const deliverable = await maySignIn(context.context.adapter, rules, email);
  if (!deliverable) {
    logger.info("sign-in email not sent: the address may not create an account");
    return false;
  }
  if (await isWithinMailLimit(email)) return true;
  logger.warn("sign-in email not sent: too many for this address in an hour");
  return false;
}

function socialProviders(google: GoogleSignInConfig | null) {
  if (google === null) return {};
  return {
    google: {
      clientId: google.clientId,
      clientSecret: google.clientSecret,
      redirectURI: publishedUrl(
        "oauthCallback",
        `/api/auth/callback/${GOOGLE_PROVIDER}`,
        env.WEB_APP_URL,
      ),
    },
  };
}

// A provider that is off still has a callback route; refusing it keeps it from answering at all.
function disabledPaths(google: GoogleSignInConfig | null): string[] {
  const off = google === null ? [`/callback/${GOOGLE_PROVIDER}`] : [];
  return [...PASSWORD_RESET_BY_CODE_PATHS, ...off];
}

function emailCodePlugins(config: AuthMethodsConfig, mail: SignInMail) {
  if (!config.methods.includes(AUTH_METHODS.emailOtp)) return [];
  return [
    emailOTP({
      sendVerificationOTP: async ({ email, otp }, context) => {
        if (!(await isDeliverable(mail, email, context))) return;
        await sendAuthEmail(
          email,
          "Your verification code",
          `<p>Your code is <strong>${otp}</strong>.</p>`,
        );
      },
    }),
  ];
}

function magicLinkPlugins(options: CreateAuthOptions, mail: SignInMail) {
  if (!options.methods.methods.includes(AUTH_METHODS.magicLink)) return [];
  return [
    magicLink({
      sendMagicLink: async ({ email, url }, context) => {
        const link = publishedUrl("magicLinkVerify", url, env.WEB_APP_URL);
        if (options.deliverLink !== undefined) return options.deliverLink(link);
        if (!(await isDeliverable(mail, email, context))) return;
        await sendAuthEmail(email, "Your sign-in link", `<p><a href="${link}">Sign in</a></p>`);
      },
    }),
  ];
}

/** better-auth with the sign-in methods `options.methods` turns on; every other one is not mounted. */
export function createAuth(options: CreateAuthOptions) {
  const { methods } = options;
  const logger = options.logger ?? createLogger({ name: "auth", level: config.log.level });
  const rules = options.signUp ?? loadSignUpRules(process.env);
  const mail = { rules, logger };
  return betterAuth({
    baseURL: env.WEB_APP_URL,
    database: drizzleAdapter(database.db, { provider: "pg" }),
    emailAndPassword: { enabled: false },
    disabledPaths: disabledPaths(methods.google),
    trustedOrigins: [...(options.trustedOrigins ?? config.cors.origins)],
    session: { expiresIn: (env.SESSION_DAYS ?? DEFAULT_SESSION_DAYS) * SECONDS_PER_DAY },
    advanced: { ipAddress: { trustedProxies: trustedProxies() } },
    onAPIError: {
      errorURL: pageUrl("errorPage", env.WEB_APP_URL),
    },
    socialProviders: socialProviders(methods.google),
    plugins: [
      signUpGate(rules),
      ...emailCodePlugins(methods, mail),
      ...magicLinkPlugins(options, mail),
      signInMethods(offeredMethods(methods.methods)),
      ...organizationPlugins,
      ...apiKeyPlugins,
    ],
  });
}

export const auth = createAuth({ methods: loadAuthMethodsEnv(process.env) });

export type Auth = typeof auth;
