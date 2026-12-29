import {
  API_KEY_OWNER_KIND,
  type ApiKeyVerifierPort,
  createApiKeyVerifier,
  hashApiKey,
  type StoredApiKey,
} from "@anbase/auth";
import { apikey } from "@khizana/db";
import type { HostDbExecutor } from "@khizana/db/host";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  API_KEY_CONFIG,
  API_KEY_FORMAT,
  API_KEY_SCOPE_STATEMENT,
} from "../../../lib/auth-api-keys";
import type { McpKeyIssuer } from "../core/ports";

const MS_PER_SECOND = 1000;
const statements = z.object({ [API_KEY_SCOPE_STATEMENT]: z.array(z.string()) });

export interface HarnessKeys {
  readonly issuer: McpKeyIssuer;
  readonly verifier: ApiKeyVerifierPort;
}

function scopesOf(permissions: string | null): string[] {
  if (permissions === null) return [];
  const parsed = statements.safeParse(JSON.parse(permissions));
  return parsed.success ? parsed.data[API_KEY_SCOPE_STATEMENT] : [];
}

/**
 * The better-auth key store, written through the test's rolled-back database instead of
 * better-auth's own connection: same table, same hash, same format, the real anbase verifier.
 */
export function createHarnessKeys(db: HostDbExecutor, now: () => Date): HarnessKeys {
  const issuer: McpKeyIssuer = {
    async issue({ userId, name, scopes, expiresInSeconds }) {
      const key = API_KEY_FORMAT.generate();
      const id = crypto.randomUUID();
      const at = now();
      await db.insert(apikey).values({
        id,
        configId: API_KEY_CONFIG.user,
        name,
        referenceId: userId,
        key: await hashApiKey(key),
        enabled: true,
        expiresAt: new Date(at.getTime() + expiresInSeconds * MS_PER_SECOND),
        permissions: JSON.stringify({ [API_KEY_SCOPE_STATEMENT]: scopes }),
        createdAt: at,
        updatedAt: at,
      });
      return { keyId: id, key };
    },
    async revoke({ userId, keyId }) {
      await db
        .update(apikey)
        .set({ enabled: false })
        .where(and(eq(apikey.id, keyId), eq(apikey.referenceId, userId)));
    },
  };

  const verifier = createApiKeyVerifier({
    format: API_KEY_FORMAT,
    now,
    store: {
      async findByHash(hash): Promise<StoredApiKey | null> {
        const [row] = await db.select().from(apikey).where(eq(apikey.key, hash));
        if (row === undefined) return null;
        return {
          id: row.id,
          owner: { kind: API_KEY_OWNER_KIND.user, userId: row.referenceId },
          scopes: scopesOf(row.permissions),
          enabled: row.enabled !== false,
          expiresAt: row.expiresAt,
          lastUsedAt: row.lastRequest,
        };
      },
      async ownerExists() {
        return true;
      },
      async touch(id, at) {
        await db.update(apikey).set({ lastRequest: at }).where(eq(apikey.id, id));
      },
    },
  });

  return { issuer, verifier };
}
