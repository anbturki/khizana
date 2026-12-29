import { getTableName } from "drizzle-orm";
import type { TransactionSql } from "postgres";
import { page, pageVersion, space, spacePin } from "../host";
import { insertUser } from "./database";
import { FIXTURE_ACTOR, type Row } from "./fixtures";

export const HOST_PAGE_TABLES = {
  space: getTableName(space),
  page: getTableName(page),
  spacePin: getTableName(spacePin),
  pageVersion: getTableName(pageVersion),
} as const;

const EMPTY_DOC = { type: "doc", content: [] };

export interface SeededSpace {
  readonly spaceId: string;
  readonly rootId: string;
}

/** A space with its root page, as the use case writes them: space first, then the root. */
export async function insertSpace(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<SeededSpace> {
  const spaceId = crypto.randomUUID();
  const rootId = crypto.randomUUID();
  const row: Row = {
    id: spaceId,
    workspace_id: workspaceId,
    root_page_id: rootId,
    name: "Probe",
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PAGE_TABLES.space)} ${tx(row)}`;
  await insertPage(tx, workspaceId, { id: rootId, space_id: spaceId, parent_id: null });
  return { spaceId, rootId };
}

/** `fields` names at least the page's id, space_id and parent_id. */
export async function insertPage(
  tx: TransactionSql,
  workspaceId: string,
  fields: Row,
): Promise<void> {
  const row: Row = {
    workspace_id: workspaceId,
    position: 0,
    title: "Probe",
    doc: tx.json(EMPTY_DOC),
    created_by: FIXTURE_ACTOR,
    updated_by: FIXTURE_ACTOR,
    ...fields,
  };
  await tx`insert into ${tx(HOST_PAGE_TABLES.page)} ${tx(row)}`;
}

export async function insertSpaceSeed(tx: TransactionSql, workspaceId: string): Promise<void> {
  await insertSpace(tx, workspaceId);
}

export async function insertSpacePin(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const { spaceId } = await insertSpace(tx, workspaceId);
  const row: Row = {
    workspace_id: workspaceId,
    member_id: await insertUser(tx),
    space_id: spaceId,
    position: 0,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PAGE_TABLES.spacePin)} ${tx(row)}`;
}

export async function insertPageVersion(
  tx: TransactionSql,
  workspaceId: string,
  overrides: Row = {},
): Promise<void> {
  const { rootId } = await insertSpace(tx, workspaceId);
  const row: Row = {
    workspace_id: workspaceId,
    page_id: rootId,
    version: 1,
    doc: tx.json(EMPTY_DOC),
    actor_id: FIXTURE_ACTOR,
    ...overrides,
  };
  await tx`insert into ${tx(HOST_PAGE_TABLES.pageVersion)} ${tx(row)}`;
}
