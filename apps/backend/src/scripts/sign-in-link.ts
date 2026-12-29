import { parseArgs } from "node:util";
import { AUTH_METHODS } from "@khizana/shared/schemas";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { prepareSettings } from "../lib/prepare-settings";

const FAILED = 1;

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(FAILED);
}

/** Prints a one-time sign-in link, so the first sign-in needs no email provider. */
async function main(): Promise<void> {
  const { values } = parseArgs({ options: { email: { type: "string" } } });
  prepareSettings();
  const email = values.email ?? process.env.OWNER_EMAIL;
  if (email === undefined) fail("Name the person: --email <address>.");

  const { createAuth } = await import("../lib/auth");
  const { loadAuthMethodsEnv } = await import("../host/auth-methods-env");
  const { loadSignUpRules, maySignIn } = await import("../lib/auth-sign-up");
  const methods = loadAuthMethodsEnv(process.env);
  if (!methods.methods.includes(AUTH_METHODS.magicLink)) {
    fail(`Links are off: add ${AUTH_METHODS.magicLink} to AUTH_METHODS, or leave it blank.`);
  }

  const links: string[] = [];
  const auth = createAuth({ methods, deliverLink: (link) => links.push(link) });
  const { adapter } = await auth.$context;
  if (!(await maySignIn(adapter, loadSignUpRules(process.env), email))) {
    fail("That address has no account and may not create one: see SIGN_UP_POLICY.");
  }
  const body = { email, errorCallbackURL: SENT_LINKS.errorPage.published };
  await auth.api.signInMagicLink({ body, headers: new Headers() });
  process.stdout.write(`${links.join("\n")}\n`);
  process.exit(0);
}

await main();
