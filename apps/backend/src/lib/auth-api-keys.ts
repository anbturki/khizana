import { createApiKeyFormat } from "@anbase/auth";
import { type ApiKeyConfigurationOptions, apiKey } from "@better-auth/api-key";
import { APIError, type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

export const API_KEY_SCOPES = ["read", "write"] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

// Least privilege: a key made without naming scopes, as every key made in the
// browser is, carries only these. Make a narrower or wider key server-side.
export const API_KEY_DEFAULT_SCOPES = [] as const satisfies readonly ApiKeyScope[];

// better-auth keeps a key's permissions as statements; the scopes are one.
export const API_KEY_SCOPE_STATEMENT = "scope";

// "default" is the configuration better-auth uses when a request names none.
export const API_KEY_CONFIG = {
  user: "default",
  organization: "organization",
} as const;

export const API_KEY_FORMAT = createApiKeyFormat({ prefix: "khizana_" });

const MAX_EXPIRY_DAYS = 365;
const SECONDS_PER_DAY = 86_400;
const DISPLAYED_KEY_CHARACTERS = 4;

const KEY_OPTIONS = {
  // Keys carry anbase's checksum, so a mistyped key is refused before a lookup.
  customKeyGenerator: async () => API_KEY_FORMAT.generate(),
  disableKeyHashing: false,
  // A key never stands in for a browser session.
  enableSessionForAPIKeys: false,
  // better-auth's own limit (10 a day) writes on every use; limit requests
  // at the route instead.
  rateLimit: { enabled: false },
  keyExpiration: {
    // Seconds at runtime (index.mjs createApiKey), whatever its type doc says.
    defaultExpiresIn: MAX_EXPIRY_DAYS * SECONDS_PER_DAY,
    maxExpiresIn: MAX_EXPIRY_DAYS,
  },
  startingCharactersConfig: {
    charactersLength: API_KEY_FORMAT.prefix.length + DISPLAYED_KEY_CHARACTERS,
  },
} satisfies ApiKeyConfigurationOptions;

const CREATE_PATH = "/api-key/create";
const UPDATE_PATH = "/api-key/update";

function refuse(message: string): never {
  throw new APIError("BAD_REQUEST", { message });
}

function isKnownScope(scope: unknown): boolean {
  return API_KEY_SCOPES.some((known) => known === scope);
}

function assertKnownScopes(permissions: unknown): void {
  if (permissions === undefined || permissions === null) return;
  if (typeof permissions !== "object") refuse("permissions must be an object.");
  for (const [statement, scopes] of Object.entries(permissions)) {
    const known =
      statement === API_KEY_SCOPE_STATEMENT && Array.isArray(scopes) && scopes.every(isKnownScope);
    if (!known) refuse(`Unknown API key scope in "${statement}".`);
  }
}

// A key's prefix belongs to the format, and every key keeps an expiry.
function assertKeyPolicy(path: string, body: object): void {
  if (path === CREATE_PATH && "prefix" in body && body.prefix !== undefined) {
    refuse("An API key's prefix is fixed.");
  }
  if (path === UPDATE_PATH && "expiresIn" in body && body.expiresIn === null) {
    refuse("An API key must keep an expiry.");
  }
  if ("permissions" in body) assertKnownScopes(body.permissions);
}

const apiKeyPolicy = {
  id: "api-key-policy",
  hooks: {
    before: [
      {
        matcher: (context) => context.path === CREATE_PATH || context.path === UPDATE_PATH,
        handler: createAuthMiddleware(async (context) => {
          const body: unknown = context.body;
          if (typeof body !== "object" || body === null) return;
          assertKeyPolicy(context.path, body);
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;

export const apiKeyPlugins = [
  apiKey([
    { ...KEY_OPTIONS, configId: API_KEY_CONFIG.user, references: "user" },
    {
      ...KEY_OPTIONS,
      configId: API_KEY_CONFIG.organization,
      references: "organization",
    },
  ]),
  apiKeyPolicy,
] as const;
