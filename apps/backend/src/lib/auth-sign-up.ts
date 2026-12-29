import { blankAsUnset, loadEnv } from "@anbase/env";
import { SIGN_UP_POLICIES, type SignUpPolicy, splitList } from "@khizana/settings";
import { APIError, type AuthContext, type BetterAuthPlugin } from "better-auth";
import { z } from "zod";

const USER_MODEL = "user";
const INVITATION_MODEL = "invitation";
const PENDING_INVITATION = "pending";
const NOT_INVITED = {
  code: "SIGN_UP_NOT_ALLOWED",
  message: "This address cannot create an account here. Ask the owner to invite you.",
} as const;

export interface SignUpRules {
  readonly policy: SignUpPolicy;
  readonly ownerEmail: string | null;
  readonly emails: readonly string[];
  readonly emailDomains: readonly string[];
}

const signUpEnvSchema = z.object({
  SIGN_UP_POLICY: blankAsUnset(z.enum(SIGN_UP_POLICIES)),
  OWNER_EMAIL: blankAsUnset(z.string()),
  SIGN_UP_ALLOWED_EMAILS: z.string().default(""),
  SIGN_UP_ALLOWED_DOMAINS: z.string().default(""),
});

export function loadSignUpRules(env: Record<string, string | undefined>): SignUpRules {
  const parsed = loadEnv(signUpEnvSchema, env);
  return {
    policy: parsed.SIGN_UP_POLICY ?? "owner",
    ownerEmail: parsed.OWNER_EMAIL?.trim().toLowerCase() ?? null,
    emails: splitList(parsed.SIGN_UP_ALLOWED_EMAILS.toLowerCase()),
    emailDomains: splitList(parsed.SIGN_UP_ALLOWED_DOMAINS.toLowerCase()),
  };
}

// Exact matches only: a listed domain does not admit its subdomains.
function isListed(rules: SignUpRules, email: string): boolean {
  const address = email.toLowerCase();
  const domain = address.slice(address.lastIndexOf("@") + 1);
  return rules.emails.includes(address) || rules.emailDomains.includes(domain);
}

function rulesAdmit(rules: SignUpRules, email: string): boolean {
  if (email.toLowerCase() === rules.ownerEmail) return true;
  switch (rules.policy) {
    case "open":
      return true;
    case "allowed":
      return isListed(rules, email);
    case "owner":
      return false;
  }
}

type Adapter = Pick<AuthContext["adapter"], "findOne" | "findMany">;

async function isInvited(adapter: Adapter, email: string): Promise<boolean> {
  const invitations = await adapter.findMany<{ readonly expiresAt: Date }>({
    model: INVITATION_MODEL,
    where: [
      { field: "email", value: email.toLowerCase() },
      { field: "status", value: PENDING_INVITATION },
    ],
  });
  const now = Date.now();
  return invitations.some(({ expiresAt }) => new Date(expiresAt).getTime() > now);
}

async function maySignUp(adapter: Adapter, rules: SignUpRules, email: string): Promise<boolean> {
  return rulesAdmit(rules, email) || (await isInvited(adapter, email));
}

/** Whether a sign-in message to this address could lead anywhere: a member, or someone who may join. */
export async function maySignIn(
  adapter: Adapter,
  rules: SignUpRules,
  email: string,
): Promise<boolean> {
  const user = await adapter.findOne<{ readonly id: string }>({
    model: USER_MODEL,
    where: [{ field: "email", value: email.toLowerCase() }],
  });
  return user !== null || (await maySignUp(adapter, rules, email));
}

/** Refuses every new account the rules do not admit, whichever way the person signs in. */
export function signUpGate(rules: SignUpRules) {
  return {
    id: "sign-up-gate",
    init: (context) => ({
      options: {
        databaseHooks: {
          user: {
            create: {
              before: async (user) => {
                if (await maySignUp(context.adapter, rules, user.email)) return;
                throw new APIError("FORBIDDEN", NOT_INVITED);
              },
            },
          },
        },
      },
    }),
  } satisfies BetterAuthPlugin;
}
