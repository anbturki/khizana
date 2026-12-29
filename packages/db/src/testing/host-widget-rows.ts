import { getTableName } from "drizzle-orm";
import type { TransactionSql } from "postgres";
import { homeLayout, homeWidget } from "../host";
import { insertUser } from "./database";
import type { Row } from "./fixtures";

export const HOST_WIDGET_TABLES = {
  homeWidget: getTableName(homeWidget),
  homeLayout: getTableName(homeLayout),
} as const;

export async function insertHomeWidget(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    member_id: await insertUser(tx),
    kind: "host_card",
    app: "platform",
    widget_key: "greeting",
    size: "m",
    position: 0,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_WIDGET_TABLES.homeWidget)} ${tx(row)}`;
}

export async function insertHomeLayout(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    member_id: await insertUser(tx),
    initialized_at: new Date(),
    ...overrides,
  };
  await tx`insert into ${tx(HOST_WIDGET_TABLES.homeLayout)} ${tx(row)}`;
}
