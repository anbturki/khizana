import { afterAll, describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import { apikey, database, user } from "@khizana/db";
import { eq } from "drizzle-orm";
import { createApiKeyVerifierAdapter } from "../lib/api-key-verifier";
import { createBetterAuthKeyIssuer } from "../lib/mcp-key-issuer";
import { createApiKeyAuthenticator } from "../modules/mcp/adapters/api-key-authenticator";
import { createDrizzleMcpConnectionRepository } from "../modules/mcp/adapters/drizzle-connections";
import { MCP_LIMITS } from "../modules/mcp/core/limits";
import { testAddresses, watchOutbox } from "./testing/auth-flows";
import { personalOrganizationOf, signUp } from "./testing/organization-flows";

const outbox = watchOutbox();
const addresses = testAddresses("mcp-keys");
const logger = createLogger({ name: "mcp-keys-test", level: "silent" });
const verifier = createApiKeyVerifierAdapter(logger);
const issuer = createBetterAuthKeyIssuer();
const connections = createDrizzleMcpConnectionRepository(database.db);
const authenticator = createApiKeyAuthenticator({ verifier, connections, logger });

afterAll(async () => {
  outbox.restore();
  await addresses.cleanUp();
});

function withKey(key: string): Request {
  return new Request("http://localhost/mcp", { headers: { authorization: `Bearer ${key}` } });
}

async function connectedKey() {
  const owner = await signUp(outbox, addresses.next());
  const workspaceId = await personalOrganizationOf(owner.userId);
  const issued = await issuer.issue({
    userId: owner.userId,
    name: "real key",
    scopes: ["read"],
    expiresInSeconds: MCP_LIMITS.keyLifetimeSeconds,
  });
  const connection = await connections.insert({
    workspaceId,
    userId: owner.userId,
    apiKeyId: issued.keyId,
    name: "real key",
    scopes: ["read"],
    miniApps: null,
  });
  return { owner, workspaceId, issued, connection };
}

describe("MCP keys made by better-auth", () => {
  test("a key authenticates through its connection, and revoking the key refuses it", async () => {
    const { owner, workspaceId, issued, connection } = await connectedKey();

    const principal = await authenticator.authenticate(withKey(issued.key));
    expect(principal).toMatchObject({
      connectionId: connection.id,
      workspaceId,
      userId: owner.userId,
      scopes: new Set(["read"]),
    });

    await issuer.revoke({ userId: owner.userId, keyId: issued.keyId });
    expect(await authenticator.authenticate(withKey(issued.key))).toBeNull();
  });

  test("a deleted user's key no longer verifies, and MCP refuses it", async () => {
    const { owner, issued } = await connectedKey();
    expect(await authenticator.authenticate(withKey(issued.key))).not.toBeNull();

    await database.db.delete(user).where(eq(user.id, owner.userId));
    try {
      expect((await verifier.verify(issued.key)).ok).toBe(false);
      expect(await authenticator.authenticate(withKey(issued.key))).toBeNull();
    } finally {
      await database.db.delete(apikey).where(eq(apikey.id, issued.keyId));
    }
  });
});
