import * as clack from "@clack/prompts";
import {
  JUDGE_MODEL_IDS,
  JUDGE_MODELS,
  type JudgeModelId,
  MINI_APPS,
  type SettingName,
  type SignUpPolicy,
  SMTP_SECURITIES,
  type StorageProvider,
  splitList,
  withDefaults,
} from "@khizana/settings";
import { CHECK_INFO, type Check, runCheck } from "./checks";
import { ask, askSecret, choose, chooseMany, confirm, type Values } from "./prompts";

const MINI_APP_LABELS: Record<(typeof MINI_APPS)[number], string> = {
  work: "Work: projects, tasks and milestones",
  gym: "Gym: plans, sets and progress",
  mailbox: "Mailbox: cannot receive mail on a normal install",
  "client-call-practice": "Client call practice: rehearse replies out loud",
};

const EXTRAS = ["google", "push", "telegram", "anthropic"] as const;
type Extra = (typeof EXTRAS)[number];

const EXTRA_CHOICES = [
  { value: "google", label: "Sign in with Google", hint: "needs an OAuth client" },
  { value: "push", label: "Browser notifications", hint: "keys are made for you" },
  { value: "telegram", label: "Reminders in Telegram", hint: "needs a bot from @BotFather" },
  { value: "anthropic", label: "Practice answers checked by Claude", hint: "needs a paid API key" },
] as const;

const EXTRA_MARKER: Record<Extra, SettingName> = {
  google: "GOOGLE_CLIENT_ID",
  push: "VAPID_PUBLIC_KEY",
  telegram: "TELEGRAM_BOT_TOKEN",
  anthropic: "ANTHROPIC_API_KEY",
};

const EXTRA_SETTINGS: Record<Extra, readonly SettingName[]> = {
  google: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  push: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_JWK", "VAPID_SUBJECT"],
  telegram: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_USERNAME"],
  anthropic: ["ANTHROPIC_API_KEY"],
};

export interface WizardContext {
  /** The saved values; empty on a first run. */
  readonly values: Values;
  readonly localUrl: string;
  readonly image: string;
  /** Ticks browser notifications before the question is asked. */
  readonly wantsPush: boolean;
}

export interface WizardAnswers {
  readonly values: Values;
  readonly wantsPush: boolean;
}

/** Repeats a group of questions until the service accepts the answers. */
async function untilAccepted(
  check: Check,
  image: string,
  questions: () => Promise<Values>,
  values: Values,
): Promise<void> {
  for (;;) {
    Object.assign(values, await questions());
    const spinner = clack.spinner();
    spinner.start(`Checking: ${CHECK_INFO[check].label}`);
    const problem = await runCheck(image, check, values);
    if (problem === null) {
      spinner.stop(`${CHECK_INFO[check].label}: works`);
      return;
    }
    spinner.error(`${CHECK_INFO[check].label}: ${problem}`);
    clack.log.info("Enter the details again, or press Ctrl+C to leave without changing anything.");
  }
}

async function askAddress(values: Values, localUrl: string): Promise<void> {
  const saved = values.WEB_APP_URL ?? localUrl;
  const isLocal = new URL(saved).hostname === "localhost";
  const place = await choose(
    "Where will you open Khizana?",
    [
      { value: "local", label: "On this computer only", hint: localUrl },
      { value: "domain", label: "On my own address", hint: "an HTTPS proxy in front of it" },
    ],
    isLocal ? "local" : "domain",
  );
  if (place === "local") {
    values.WEB_APP_URL = localUrl;
    return;
  }
  const draft = { ...values, WEB_APP_URL: isLocal ? "https://" : saved };
  values.WEB_APP_URL = await ask(
    "WEB_APP_URL",
    "The full address, such as https://home.example.com",
    draft,
  );
}

async function askSignUp(values: Values): Promise<void> {
  const policy = await choose<SignUpPolicy>(
    "Who may create an account?",
    [
      { value: "owner", label: "Only me", hint: "others join by invitation" },
      { value: "allowed", label: "People and domains I list" },
      { value: "open", label: "Anyone who can open the page", hint: "a public sign-up" },
    ],
    (values.SIGN_UP_POLICY || "owner") as SignUpPolicy,
  );
  values.SIGN_UP_POLICY = policy;
  if (policy !== "allowed") return;
  values.SIGN_UP_ALLOWED_EMAILS = await ask(
    "SIGN_UP_ALLOWED_EMAILS",
    "Email addresses, comma separated (Enter for none)",
    values,
  );
  values.SIGN_UP_ALLOWED_DOMAINS = await ask(
    "SIGN_UP_ALLOWED_DOMAINS",
    "Email domains, comma separated (Enter for none)",
    values,
  );
}

async function smtpQuestions(values: Values): Promise<Values> {
  const next: Values = { ...values, EMAIL_PROVIDER: "smtp" };
  next.SMTP_HOST = await ask("SMTP_HOST", "Mail server, such as smtp.example.com", next);
  next.SMTP_PORT = await ask("SMTP_PORT", "Port", next);
  next.SMTP_SECURITY = await choose(
    "Encryption",
    SMTP_SECURITIES.map((value) => ({ value, label: value })),
    (next.SMTP_SECURITY || "starttls") as (typeof SMTP_SECURITIES)[number],
  );
  next.SMTP_USER = await ask("SMTP_USER", "User name (Enter for none)", next);
  next.SMTP_PASSWORD =
    next.SMTP_USER === "" ? "" : await askSecret("SMTP_PASSWORD", "Password", next);
  next.EMAIL_FROM_ADDRESS = await ask("EMAIL_FROM_ADDRESS", "Send email from this address", next);
  return next;
}

const WIZARD_EMAIL_CHOICES = [
  { value: "logging", label: "Not now", hint: "sign in with a link from this terminal" },
  { value: "smtp", label: "My mail server (SMTP)" },
] as const;

async function askEmail(values: Values, image: string): Promise<void> {
  const saved = values.EMAIL_PROVIDER || "logging";
  const isListed = WIZARD_EMAIL_CHOICES.some(({ value }) => value === saved);
  // A provider set by hand in settings.env stays a choice, so a second run cannot lose it.
  const kept = isListed ? [] : [{ value: saved, label: `Keep the saved one: ${saved}` }];
  const provider = await choose<string>(
    "How should Khizana send email?",
    [...WIZARD_EMAIL_CHOICES, ...kept],
    saved,
  );
  if (provider === "smtp") {
    await untilAccepted("smtp", image, () => smtpQuestions(values), values);
    return;
  }
  values.EMAIL_PROVIDER = provider;
}

async function s3Questions(values: Values): Promise<Values> {
  const next: Values = { ...values, STORAGE_PROVIDER: "s3" };
  next.S3_ENDPOINT = await ask("S3_ENDPOINT", "The S3 service's address", next);
  next.S3_BUCKET = await ask("S3_BUCKET", "Bucket", next);
  next.S3_REGION = await ask("S3_REGION", "Region", next);
  next.S3_ACCESS_KEY_ID = await ask("S3_ACCESS_KEY_ID", "Access key id", next);
  next.S3_SECRET_ACCESS_KEY = await askSecret("S3_SECRET_ACCESS_KEY", "Secret access key", next);
  return next;
}

async function askStorage(values: Values, image: string): Promise<void> {
  const provider = await choose<StorageProvider>(
    "Where should uploaded files be kept?",
    [
      { value: "local", label: "On this computer" },
      { value: "s3", label: "In an S3-compatible bucket" },
    ],
    (values.STORAGE_PROVIDER || "local") as StorageProvider,
  );
  if (provider === "local") values.STORAGE_PROVIDER = provider;
  else await untilAccepted("storage", image, () => s3Questions(values), values);
}

async function googleQuestions(values: Values): Promise<Values> {
  const next = { ...values };
  const redirect = new URL("/auth/callback/google", values.WEB_APP_URL).toString();
  clack.log.info(
    `Create a web client at https://console.cloud.google.com/auth/clients with this redirect address:\n${redirect}`,
  );
  next.GOOGLE_CLIENT_ID = await ask("GOOGLE_CLIENT_ID", "Client id", next);
  next.GOOGLE_CLIENT_SECRET = await askSecret("GOOGLE_CLIENT_SECRET", "Client secret", next);
  return next;
}

async function telegramQuestions(values: Values): Promise<Values> {
  const next = { ...values };
  next.TELEGRAM_BOT_TOKEN = await askSecret("TELEGRAM_BOT_TOKEN", "Bot token", next);
  next.TELEGRAM_BOT_USERNAME = await ask("TELEGRAM_BOT_USERNAME", "Bot user name", next);
  return next;
}

function dollars(price: number): string {
  return `$${price / 1_000_000}`;
}

const JUDGE_MODEL_CHOICES = JUDGE_MODEL_IDS.map((value) => {
  const { label, inputPrice, outputPrice } = JUDGE_MODELS[value];
  const hint = `${dollars(inputPrice)} in, ${dollars(outputPrice)} out per million tokens`;
  return { value, label, hint };
});

async function anthropicQuestions(values: Values): Promise<Values> {
  const next = { ...values };
  const message = "API key from https://platform.claude.com/settings/keys";
  next.ANTHROPIC_API_KEY = await askSecret("ANTHROPIC_API_KEY", message, next);
  const model = withDefaults(next).AI_JUDGE_ANTHROPIC_MODEL as JudgeModelId;
  next.AI_JUDGE_ANTHROPIC_MODEL = await choose("Model", JUDGE_MODEL_CHOICES, model);
  return next;
}

async function askExtras({ image, wantsPush }: WizardContext, values: Values): Promise<boolean> {
  const isOn = (extra: Extra) => (values[EXTRA_MARKER[extra]] ?? "") !== "";
  const current = EXTRAS.filter((extra) => isOn(extra) || (extra === "push" && wantsPush));
  // Telegram delivers messages only to an https address.
  const isPublic = values.WEB_APP_URL?.startsWith("https://") ?? false;
  const offered = EXTRA_CHOICES.filter(({ value }) => value !== "telegram" || isPublic);
  const wanted = await chooseMany("Anything else to turn on?", offered, current);
  for (const extra of EXTRAS) {
    if (wanted.includes(extra)) continue;
    for (const name of EXTRA_SETTINGS[extra]) values[name] = "";
  }
  if (wanted.includes("google")) {
    await untilAccepted("google", image, () => googleQuestions(values), values);
  }
  if (wanted.includes("telegram")) {
    await untilAccepted("telegram", image, () => telegramQuestions(values), values);
  }
  if (wanted.includes("anthropic")) {
    await untilAccepted("anthropic", image, () => anthropicQuestions(values), values);
  }
  return wanted.includes("push");
}

/** Asks everything. Nothing is written until it returns. */
export async function runWizard(context: WizardContext): Promise<WizardAnswers> {
  const values = { ...context.values };
  values.OWNER_EMAIL = await ask("OWNER_EMAIL", "Your email address", values);
  await askAddress(values, context.localUrl);
  const saved = splitList(withDefaults(values).HOST_MINI_APPS ?? "");
  // Mailbox cannot receive mail here, so it is offered only to someone who already turned it on.
  const offered = MINI_APPS.filter((app) => app !== "mailbox" || saved.includes(app));
  const apps = await chooseMany(
    "Which mini-apps do you want? Pages is always there.",
    offered.map((value) => ({ value, label: MINI_APP_LABELS[value] })),
    saved,
  );
  // Blank means the default apps, so choosing none is written as a comma.
  values.HOST_MINI_APPS = apps.length === 0 ? "," : apps.join(",");
  await askSignUp(values);
  await askEmail(values, context.image);
  await askStorage(values, context.image);
  const wantsPush = await askExtras(context, values);
  return { values, wantsPush };
}

export function confirmPlan(lines: readonly string[]): Promise<boolean> {
  clack.note(lines.join("\n"), "Ready to set up");
  return confirm("Start Khizana with these settings?");
}
