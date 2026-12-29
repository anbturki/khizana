import type { z } from "zod";
import { DEFAULT_JUDGE_MODEL, JUDGE_MODEL_IDS } from "./judge-models";
import {
  BACKUP_TARGETS,
  choice,
  choices,
  EMAIL_PROVIDERS,
  LOG_LEVELS,
  MAIL_PROVISIONERS,
  MINI_APPS,
  SHAPES,
  SIGN_IN_METHODS,
  SIGN_UP_POLICIES,
  SMTP_SECURITIES,
  STORAGE_PROVIDERS,
} from "./kinds";

export const SETTING_GROUPS = {
  general: "General",
  signIn: "Sign-in and sign-up",
  email: "Email",
  storage: "File storage",
  apps: "Mini-apps",
  notifications: "Notifications",
  ai: "Answer check with Claude",
  mailbox: "Mail domains for the Mailbox app",
  backup: "Backups",
  keys: "Keys",
  database: "Database",
} as const;
export type SettingGroup = keyof typeof SETTING_GROUPS;

export const GENERATED = { base64Key: "base64-key", password: "password" } as const;
export type Generated = (typeof GENERATED)[keyof typeof GENERATED];

export interface Setting {
  readonly group: SettingGroup;
  /** One line: what it does, and what happens without it. */
  readonly about: string;
  readonly shape: z.ZodType;
  /** The closed set the value comes from, when there is one. */
  readonly values?: readonly string[];
  /** Used when the setting is blank. */
  readonly default?: string;
  readonly required?: boolean;
  /** Needed only while another setting has this value. */
  readonly requiredWhen?: { readonly setting: string; readonly is: string };
  readonly secret?: boolean;
  /** `khizana setup` creates the value; nobody types it. */
  readonly generated?: Generated;
  /** The installer sets it from its own compose file, so it is not a choice there. */
  readonly managed?: boolean;
  /** An example for .env.example in development, when the default does not fit there. */
  readonly example?: string;
}

const whenEmail = (is: string) => ({ setting: "EMAIL_PROVIDER", is });
const whenS3 = { setting: "STORAGE_PROVIDER", is: "s3" };

export const SETTINGS = {
  WEB_APP_URL: {
    group: "general",
    about:
      "The address people open. Links in email, sign-in and the agent endpoint (/mcp) are built from it.",
    shape: SHAPES.url,
    default: "http://localhost:3960",
    managed: true,
  },
  TRUSTED_ORIGINS: {
    group: "general",
    about:
      "More addresses the app may be opened from, comma separated. WEB_APP_URL is always trusted.",
    shape: SHAPES.origins,
  },
  TRUSTED_PROXIES: {
    group: "general",
    about:
      "Addresses of your own proxies, as IP addresses or ranges, comma separated. Needed only when a request passes through more than one, so that each visitor gets their own sign-in limit.",
    shape: SHAPES.proxies,
  },
  LOG_LEVEL: {
    group: "general",
    about: "How much the API writes to its log.",
    shape: choice(LOG_LEVELS),
    values: LOG_LEVELS,
    default: "info",
  },
  PORT: {
    group: "general",
    about: "The port the API listens on. The web app has its own.",
    shape: SHAPES.port,
    default: "3961",
    managed: true,
  },
  API_INTERNAL_URL: {
    group: "general",
    about: "Where the web server reaches the API. Never shown to anyone.",
    shape: SHAPES.url,
    default: "http://localhost:3961",
    managed: true,
  },

  OWNER_EMAIL: {
    group: "signIn",
    about: "The person this Khizana belongs to. They can always create their account.",
    shape: SHAPES.email,
    requiredWhen: { setting: "SIGN_UP_POLICY", is: "owner" },
    example: "you@example.com",
  },
  SIGN_UP_POLICY: {
    group: "signIn",
    about:
      "Who may create an account: owner (only OWNER_EMAIL), allowed (also the two lists below) or open (anyone who can reach the page). People with a pending workspace invitation can always join.",
    shape: choice(SIGN_UP_POLICIES),
    values: SIGN_UP_POLICIES,
    default: "owner",
  },
  SIGN_UP_ALLOWED_EMAILS: {
    group: "signIn",
    about: "Email addresses that may create an account when SIGN_UP_POLICY is allowed.",
    shape: SHAPES.emails,
  },
  SIGN_UP_ALLOWED_DOMAINS: {
    group: "signIn",
    about:
      "Email domains that may create an account when SIGN_UP_POLICY is allowed. Subdomains are not included.",
    shape: SHAPES.domains,
  },
  AUTH_METHODS: {
    group: "signIn",
    about:
      "The ways to sign in, comma separated. Blank turns on Google (once its client is set), a code by email and a link by email.",
    shape: choices(SIGN_IN_METHODS),
    values: SIGN_IN_METHODS,
  },
  SESSION_DAYS: {
    group: "signIn",
    about: "Days a person stays signed in without opening the app.",
    shape: SHAPES.positive,
    default: "7",
  },
  GOOGLE_CLIENT_ID: {
    group: "signIn",
    about:
      "Google sign-in client id. Its redirect address is WEB_APP_URL followed by /auth/callback/google. Blank leaves Google sign-in off.",
    shape: SHAPES.text,
  },
  GOOGLE_CLIENT_SECRET: {
    group: "signIn",
    about: "Google sign-in client secret, paired with GOOGLE_CLIENT_ID.",
    shape: SHAPES.secret,
    secret: true,
  },

  EMAIL_PROVIDER: {
    group: "email",
    about:
      "How email is sent: logging (nothing is sent; sign in with a link from `khizana sign-in-link`), smtp (any mail server or email service), or mailpit (a local inbox for development).",
    shape: choice(EMAIL_PROVIDERS),
    values: EMAIL_PROVIDERS,
    default: "logging",
  },
  EMAIL_FROM_ADDRESS: {
    group: "email",
    about: "The address email is sent from. Needed by every provider except logging.",
    shape: SHAPES.email,
  },
  EMAIL_FROM_NAME: {
    group: "email",
    about: "The name shown beside the sender address.",
    shape: SHAPES.text,
    default: "Khizana",
  },
  SMTP_HOST: {
    group: "email",
    about: "Your mail server's host name.",
    shape: SHAPES.text,
    requiredWhen: whenEmail("smtp"),
  },
  SMTP_PORT: {
    group: "email",
    about: "Your mail server's port: usually 587 for starttls and 465 for tls.",
    shape: SHAPES.port,
    default: "587",
  },
  SMTP_SECURITY: {
    group: "email",
    about:
      "starttls (refuses a server without encryption), tls (encrypted from the first byte), or none (only for a server on your own network).",
    shape: choice(SMTP_SECURITIES),
    values: SMTP_SECURITIES,
    default: "starttls",
  },
  SMTP_USER: {
    group: "email",
    about: "The mail server's user name. Blank sends without signing in.",
    shape: SHAPES.text,
  },
  SMTP_PASSWORD: {
    group: "email",
    about: "The mail server's password.",
    shape: SHAPES.secret,
    secret: true,
  },
  MAILPIT_URL: {
    group: "email",
    about: "Mailpit's address, for the mailpit provider.",
    shape: SHAPES.url,
    default: "http://localhost:8025",
  },
  EMAIL_APP_DAILY_BUDGET: {
    group: "email",
    about: "Most recipients per day for all mini-app mail together. Sign-in mail is not counted.",
    shape: SHAPES.count,
    default: "200",
  },

  STORAGE_PROVIDER: {
    group: "storage",
    about:
      "Where uploaded files are kept: local (a folder on this machine) or s3 (any S3-compatible service).",
    shape: choice(STORAGE_PROVIDERS),
    values: STORAGE_PROVIDERS,
    default: "local",
  },
  STORAGE_DIR: {
    group: "storage",
    about: "The folder for uploaded files when STORAGE_PROVIDER is local.",
    shape: SHAPES.text,
    default: "./data/files",
    managed: true,
  },
  S3_ENDPOINT: {
    group: "storage",
    about:
      "The S3 service's address, such as https://s3.us-east-1.amazonaws.com or https://<account>.r2.cloudflarestorage.com.",
    shape: SHAPES.url,
    requiredWhen: whenS3,
  },
  S3_BUCKET: {
    group: "storage",
    about: "A bucket that already exists.",
    shape: SHAPES.text,
    requiredWhen: whenS3,
  },
  S3_REGION: {
    group: "storage",
    about: "The bucket's region. Cloudflare R2 uses auto.",
    shape: SHAPES.text,
    default: "auto",
  },
  S3_ACCESS_KEY_ID: {
    group: "storage",
    about: "An access key that can read, write and delete objects in the bucket.",
    shape: SHAPES.text,
    requiredWhen: whenS3,
  },
  S3_SECRET_ACCESS_KEY: {
    group: "storage",
    about: "The access key's secret.",
    shape: SHAPES.secret,
    secret: true,
    requiredWhen: whenS3,
  },
  FILE_MAX_MB: {
    group: "storage",
    about: "The largest file a person can upload, in megabytes, up to 100.",
    shape: SHAPES.fileMegabytes,
    default: "25",
  },
  WORKSPACE_STORAGE_MB: {
    group: "storage",
    about: "How much each workspace can keep in files, in megabytes.",
    shape: SHAPES.positive,
    default: "1024",
  },

  HOST_MINI_APPS: {
    group: "apps",
    about:
      "The mini-apps people can add, comma separated. Pages is always there. Leave mailbox out on a normal install: it cannot receive mail without a separate Cloudflare Workers deployment, which has no instructions yet.",
    // `fixture` is the example app used by the tests; it is accepted and never offered.
    shape: choices([...MINI_APPS, "fixture"]),
    values: MINI_APPS,
    default: MINI_APPS.filter((app) => app !== "mailbox").join(","),
  },

  TELEGRAM_BOT_TOKEN: {
    group: "notifications",
    about:
      "A bot token from @BotFather, for reminders and commands in Telegram. Blank leaves Telegram off.",
    shape: SHAPES.secret,
    secret: true,
  },
  TELEGRAM_BOT_USERNAME: {
    group: "notifications",
    about: "The bot's user name, used in the link people open to connect their chat.",
    shape: SHAPES.text,
  },
  TELEGRAM_WEBHOOK_SECRET: {
    group: "notifications",
    about:
      "Sent by Telegram with every message, so nobody else can post commands. Commands need this and an https address.",
    shape: SHAPES.secret,
    secret: true,
    generated: GENERATED.password,
  },
  VAPID_PUBLIC_KEY: {
    group: "notifications",
    about:
      "Public half of the browser push key. Push is off until all three VAPID settings are set.",
    shape: SHAPES.text,
  },
  VAPID_PRIVATE_JWK: {
    group: "notifications",
    about:
      "Private half of the browser push key, as a JSON Web Key. A new pair ends every push subscription.",
    shape: SHAPES.json,
    secret: true,
  },
  VAPID_SUBJECT: {
    group: "notifications",
    about: "How push services can reach you: a mailto: or https: address.",
    shape: SHAPES.text,
  },

  ANTHROPIC_API_KEY: {
    group: "ai",
    about:
      "A Claude API key from platform.claude.com, for checking practice answers. Blank leaves the check off.",
    shape: SHAPES.secret,
    secret: true,
  },
  AI_JUDGE_ANTHROPIC_MODEL: {
    group: "ai",
    about:
      "The Claude model that checks answers. The spending caps are counted at this model's own price.",
    shape: choice(JUDGE_MODEL_IDS),
    values: JUDGE_MODEL_IDS,
    default: DEFAULT_JUDGE_MODEL,
  },
  AI_JUDGE_DAILY_SPEND_CAP_MICRO_USD: {
    group: "ai",
    about: "Most one person can spend per day, in millionths of a US dollar.",
    shape: SHAPES.count,
    default: "1000000",
  },
  AI_JUDGE_GLOBAL_DAILY_SPEND_CAP_MICRO_USD: {
    group: "ai",
    about: "Most everyone together can spend per day, in millionths of a US dollar.",
    shape: SHAPES.count,
    default: "20000000",
  },

  EMAIL_DOMAINS: {
    group: "mailbox",
    about:
      'Mail domains the Mailbox app may use, each for one workspace: [{"name":"mail.example.com","workspaceId":"<id>"}]. Receiving mail needs the Cloudflare Workers deployment.',
    shape: SHAPES.json,
  },
  MAIL_PROVISIONER_KIND: {
    group: "mailbox",
    about: "Lets the Mailbox app set up mail domains in your DNS by itself. Blank leaves that off.",
    shape: choice(MAIL_PROVISIONERS),
    values: MAIL_PROVISIONERS,
  },
  CLOUDFLARE_MAIL_API_TOKEN: {
    group: "mailbox",
    about: "A Cloudflare token that can edit DNS and Email Routing rules in one zone.",
    shape: SHAPES.secret,
    secret: true,
    requiredWhen: { setting: "MAIL_PROVISIONER_KIND", is: "cloudflare" },
  },
  CLOUDFLARE_MAIL_ZONE_ID: {
    group: "mailbox",
    about: "The id of that Cloudflare zone.",
    shape: SHAPES.text,
    requiredWhen: { setting: "MAIL_PROVISIONER_KIND", is: "cloudflare" },
  },
  MAIL_INBOUND_WORKER_NAME: {
    group: "mailbox",
    about: "The Cloudflare Worker that receives the mail.",
    shape: SHAPES.text,
    requiredWhen: { setting: "MAIL_PROVISIONER_KIND", is: "cloudflare" },
  },
  MAIL_RESERVED_DOMAINS: {
    group: "mailbox",
    about: "Domains, with everything under them, that the Mailbox app must never touch.",
    shape: SHAPES.domains,
  },

  BACKUP_TARGETS: {
    group: "backup",
    about:
      "Where a daily export of each workspace goes: s3 (any S3-compatible bucket). Blank makes none. Khizana never deletes an export, so give the bucket a rule that expires old ones. An export holds uploaded files and what each mini-app exports, not accounts or history, and is read back app by app with Import. For a full copy use `khizana backup`.",
    shape: choices(BACKUP_TARGETS),
    values: BACKUP_TARGETS,
  },
  BACKUP_CRON: {
    group: "backup",
    about: "When copies are made, as a cron line in UTC.",
    shape: SHAPES.text,
    default: "0 3 * * *",
  },
  BACKUP_S3_ENDPOINT: {
    group: "backup",
    about: "The S3 service's address for copies. Use another bucket than the one for files.",
    shape: SHAPES.url,
  },
  BACKUP_S3_BUCKET: { group: "backup", about: "The bucket for copies.", shape: SHAPES.text },
  BACKUP_S3_REGION: {
    group: "backup",
    about: "The bucket's region.",
    shape: SHAPES.text,
    default: "auto",
  },
  BACKUP_S3_ACCESS_KEY_ID: {
    group: "backup",
    about: "An access key for that bucket.",
    shape: SHAPES.text,
  },
  BACKUP_S3_SECRET_ACCESS_KEY: {
    group: "backup",
    about: "The access key's secret.",
    shape: SHAPES.secret,
    secret: true,
  },

  BETTER_AUTH_SECRET: {
    group: "keys",
    about: "Signs sessions. Changing it signs everyone out.",
    shape: SHAPES.sessionSecret,
    required: true,
    secret: true,
    generated: GENERATED.base64Key,
  },
  PAGE_CURSOR_KEY: {
    group: "keys",
    about: "Protects the position in long lists. Changing it sends open lists back to their start.",
    shape: SHAPES.key,
    required: true,
    secret: true,
    generated: GENERATED.base64Key,
  },
  AUDIT_CURSOR_KEY: {
    group: "keys",
    about: "The same, for the activity log.",
    shape: SHAPES.key,
    required: true,
    secret: true,
    generated: GENERATED.base64Key,
  },
  NOTIFY_UNSUBSCRIBE_KEY: {
    group: "keys",
    about: "Signs the unsubscribe link in emails. Changing it breaks links already sent.",
    shape: SHAPES.key,
    required: true,
    secret: true,
    generated: GENERATED.base64Key,
  },

  DATABASE_URL: {
    group: "database",
    about: "Postgres, as the role the app uses. That role cannot change tables.",
    shape: SHAPES.database,
    required: true,
    secret: true,
    managed: true,
    example: "postgres://khizana_app:app_role@localhost:3962/app",
  },
  DATABASE_MIGRATION_URL: {
    group: "database",
    about: "Postgres, as the owner of the tables. Used only to install and upgrade.",
    shape: SHAPES.database,
    secret: true,
    managed: true,
    example: "postgres://postgres:postgres@localhost:3962/app",
  },
  DATABASE_APP_ROLE_PASSWORD: {
    group: "database",
    about: "The password of the app's role, khizana_app.",
    shape: SHAPES.secret,
    secret: true,
    generated: GENERATED.password,
    example: "app_role",
  },
} as const satisfies Record<string, Setting>;

export type SettingName = keyof typeof SETTINGS;
export const SETTING_NAMES = Object.keys(SETTINGS) as SettingName[];

export function settingOf(name: SettingName): Setting {
  return SETTINGS[name];
}

export function isSettingName(name: string): name is SettingName {
  return Object.hasOwn(SETTINGS, name);
}
