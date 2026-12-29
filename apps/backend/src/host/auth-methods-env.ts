import { blankAsUnset, loadEnv } from "@anbase/env";
import { splitList } from "@khizana/settings";
import { AUTH_ENV_KEYS } from "@khizana/shared/host";
import { AUTH_METHODS, type AuthMethod, DEFAULT_AUTH_METHODS } from "@khizana/shared/schemas";
import { z } from "zod";

export interface GoogleSignInConfig {
  readonly clientId: string;
  readonly clientSecret: string;
}

/** The sign-in methods this deployment offers; a method's settings are present exactly when it is. */
export interface AuthMethodsConfig {
  readonly methods: readonly AuthMethod[];
  readonly google: GoogleSignInConfig | null;
}

const authMethodsEnvShape = z.object({
  [AUTH_ENV_KEYS.methods]: blankAsUnset(
    z
      .string()
      .transform(splitList)
      .pipe(z.array(z.enum(AUTH_METHODS)).min(1)),
  ),
  [AUTH_ENV_KEYS.googleClientId]: blankAsUnset(z.string()),
  [AUTH_ENV_KEYS.googleClientSecret]: blankAsUnset(z.string()),
});

type AuthMethodsEnv = z.output<typeof authMethodsEnvShape>;

const REQUIRED_SETTINGS: Partial<Record<AuthMethod, readonly (keyof AuthMethodsEnv)[]>> = {
  [AUTH_METHODS.google]: [AUTH_ENV_KEYS.googleClientId, AUTH_ENV_KEYS.googleClientSecret],
};

const authMethodsEnvSchema = authMethodsEnvShape.superRefine((env, context) => {
  for (const method of env[AUTH_ENV_KEYS.methods] ?? []) {
    for (const key of REQUIRED_SETTINGS[method] ?? []) {
      if (env[key] !== undefined) continue;
      const message = `Required when ${AUTH_ENV_KEYS.methods} includes ${method}.`;
      context.addIssue({ code: "custom", path: [key], message });
    }
  }
});

function googleOf(env: AuthMethodsEnv): GoogleSignInConfig | null {
  const clientId = env[AUTH_ENV_KEYS.googleClientId];
  const clientSecret = env[AUTH_ENV_KEYS.googleClientSecret];
  if (clientId === undefined || clientSecret === undefined) return null;
  return { clientId, clientSecret };
}

/**
 * Unset AUTH_METHODS keeps the built-in methods, Google only once its client is set. A listed
 * method without its settings throws a ConfigError naming the missing key, never a value.
 */
export function loadAuthMethodsEnv(env: Record<string, string | undefined>): AuthMethodsConfig {
  const parsed = loadEnv(authMethodsEnvSchema, env);
  const listed: readonly AuthMethod[] = parsed[AUTH_ENV_KEYS.methods] ?? DEFAULT_AUTH_METHODS;
  const google = listed.includes(AUTH_METHODS.google) ? googleOf(parsed) : null;
  const configured = new Set<AuthMethod>(listed);
  if (google === null) configured.delete(AUTH_METHODS.google);
  const methods = Object.values(AUTH_METHODS).filter((method) => configured.has(method));
  return { methods, google };
}
