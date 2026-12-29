import {
  API_KEY_OWNER_KIND,
  type ApiKeyOwner,
  type ApiKeyVerifierPort,
  createApiKeyVerifier,
  type StoredApiKey,
} from "@anbase/auth";
import type { Logger } from "@anbase/logger";
import { API_KEY_TABLE_NAME, defaultKeyHasher } from "@better-auth/api-key";
import { auth } from "./auth";
import { API_KEY_CONFIG, API_KEY_FORMAT, API_KEY_SCOPE_STATEMENT } from "./auth-api-keys";

const LAST_USED_THROTTLE_MS = 300000;

interface ApiKeyRow {
  readonly id: string;
  readonly configId: string | null;
  readonly referenceId: string;
  readonly enabled: boolean | null;
  readonly expiresAt: Date | null;
  readonly lastRequest: Date | null;
  readonly permissions: string | null;
}

function ownerOf(row: ApiKeyRow): ApiKeyOwner {
  if (row.configId === API_KEY_CONFIG.organization) {
    return { kind: API_KEY_OWNER_KIND.organization, organizationId: row.referenceId };
  }
  return { kind: API_KEY_OWNER_KIND.user, userId: row.referenceId };
}

function ownerId(owner: ApiKeyOwner): string {
  return owner.kind === API_KEY_OWNER_KIND.organization ? owner.organizationId : owner.userId;
}

function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function scopesOf(permissions: string | null): string[] {
  if (permissions === null) return [];
  const statements = parsed(permissions);
  if (typeof statements !== "object" || statements === null) return [];
  if (!(API_KEY_SCOPE_STATEMENT in statements)) return [];
  const scopes: unknown = statements[API_KEY_SCOPE_STATEMENT];
  if (!Array.isArray(scopes)) return [];
  return scopes.filter((scope): scope is string => typeof scope === "string");
}

function stored(row: ApiKeyRow): StoredApiKey {
  return {
    id: row.id,
    owner: ownerOf(row),
    scopes: scopesOf(row.permissions),
    enabled: row.enabled !== false,
    expiresAt: row.expiresAt,
    lastUsedAt: row.lastRequest,
  };
}

// Build it once at the composition root with the app's logger, then verify a
// request with bearerToken(request) from @anbase/auth and
// verifier.verify(token, { scopes }).
export function createApiKeyVerifierAdapter(logger: Logger): ApiKeyVerifierPort {
  return createApiKeyVerifier({
    format: API_KEY_FORMAT,
    hash: defaultKeyHasher,
    lastUsedThrottleMs: LAST_USED_THROTTLE_MS,
    store: {
      async findByHash(hash) {
        const { adapter } = await auth.$context;
        const row = await adapter.findOne<ApiKeyRow>({
          model: API_KEY_TABLE_NAME,
          where: [{ field: "key", value: hash }],
        });
        return row === null ? null : stored(row);
      },
      async ownerExists(owner) {
        const { adapter } = await auth.$context;
        const where = [{ field: "id", value: ownerId(owner) }];
        return (await adapter.findOne<{ id: string }>({ model: owner.kind, where })) !== null;
      },
      async touch(id, at) {
        const { adapter } = await auth.$context;
        await adapter.update({
          model: API_KEY_TABLE_NAME,
          where: [{ field: "id", value: id }],
          update: { lastRequest: at },
        });
      },
    },
    onTouchError: (error) => logger.warn({ err: error }, "api key last-used write failed"),
  });
}
