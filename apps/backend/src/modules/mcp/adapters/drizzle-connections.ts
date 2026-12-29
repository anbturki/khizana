import { apikey } from "@khizana/db";
import { type HostDbExecutor, mcpConnection } from "@khizana/db/host";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import type {
  McpConnection,
  McpConnectionOwner,
  McpConnectionRepository,
  NewMcpConnection,
} from "../core/ports";

type ConnectionRow = typeof mcpConnection.$inferSelect;

function toConnection(row: ConnectionRow): McpConnection {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    userId: row.userId,
    apiKeyId: row.apiKeyId,
    name: row.name,
    scopes: row.scopes,
    miniApps: row.miniApps,
    createdAt: row.createdAt,
    revokedAt: row.revokedAt,
  };
}

function activeOf(owner: McpConnectionOwner) {
  return and(
    eq(mcpConnection.workspaceId, owner.workspaceId),
    eq(mcpConnection.userId, owner.userId),
    isNull(mcpConnection.revokedAt),
  );
}

export function createDrizzleMcpConnectionRepository(
  exec: HostDbExecutor,
): McpConnectionRepository {
  return {
    async insert(connection: NewMcpConnection) {
      const values = {
        ...connection,
        scopes: [...connection.scopes],
        miniApps: connection.miniApps && [...connection.miniApps],
      };
      const [row] = await exec.insert(mcpConnection).values(values).returning();
      if (row === undefined) throw new Error("mcp connection insert returned no row");
      return toConnection(row);
    },

    async findActiveByApiKey(apiKeyId) {
      const [row] = await exec
        .select()
        .from(mcpConnection)
        .where(and(eq(mcpConnection.apiKeyId, apiKeyId), isNull(mcpConnection.revokedAt)));
      return row === undefined ? null : toConnection(row);
    },

    async countActive(owner) {
      const [row] = await exec
        .select({ total: count() })
        .from(mcpConnection)
        .where(activeOf(owner));
      return row?.total ?? 0;
    },

    async listActive(owner) {
      const rows = await exec
        .select({ connection: mcpConnection, lastUsedAt: apikey.lastRequest })
        .from(mcpConnection)
        .innerJoin(apikey, eq(apikey.id, mcpConnection.apiKeyId))
        .where(activeOf(owner))
        .orderBy(desc(mcpConnection.createdAt), desc(mcpConnection.id));
      return rows.map((row) => ({ ...toConnection(row.connection), lastUsedAt: row.lastUsedAt }));
    },

    async revoke(input) {
      const [row] = await exec
        .update(mcpConnection)
        .set({ revokedAt: input.at, revokedBy: input.revokedBy, updatedAt: input.at })
        .where(and(eq(mcpConnection.id, input.connectionId), activeOf(input)))
        .returning();
      return row === undefined ? null : toConnection(row);
    },
  };
}
