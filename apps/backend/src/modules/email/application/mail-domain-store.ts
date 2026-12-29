import type { AuditedScope } from "../../audit/core/run-audited";

export interface MailDomainRow {
  readonly name: string;
  readonly workspaceId: string;
  readonly app: string;
  readonly claimedBy: string | null;
  readonly claimedAt: Date;
  readonly inboundReady: boolean;
  readonly sendingReady: boolean;
  readonly checkedAt: Date | null;
}

export type NewMailDomain = Pick<MailDomainRow, "name" | "workspaceId" | "app" | "claimedBy">;

export interface MailDomainReadiness {
  readonly inboundReady: boolean;
  readonly sendingReady: boolean;
  readonly checkedAt: Date;
}

export type MailDomainHolder = Pick<MailDomainRow, "workspaceId" | "app">;

export interface MailDomainStore {
  /** Across workspaces: a name belongs to one workspace at a time. */
  find(name: string): Promise<MailDomainRow | null>;
  listForApp(workspaceId: string, app: string): Promise<readonly MailDomainRow[]>;
  /** Null when the name is already held, by anyone. */
  insert(row: NewMailDomain): Promise<MailDomainRow | null>;
  /** Removes the name only while the given workspace app holds it. */
  remove(name: string, workspaceId: string, app: string): Promise<boolean>;
  /** Null unless the given workspace app holds the name. */
  setReadiness(
    name: string,
    holder: MailDomainHolder,
    readiness: MailDomainReadiness,
  ): Promise<MailDomainRow | null>;
}

export interface MailDomainProvisionRow {
  readonly name: string;
  readonly workspaceId: string;
  readonly zoneId: string;
  readonly provisionedBy: string | null;
  readonly provisionedAt: Date;
}

export type NewMailDomainProvision = Omit<MailDomainProvisionRow, "provisionedAt">;

/** The domains Khizana set up in its own zone; a name belongs to one workspace. */
export interface MailDomainProvisionStore {
  find(name: string): Promise<MailDomainProvisionRow | null>;
  /** Null when the name is already provisioned, for anyone. */
  insert(row: NewMailDomainProvision): Promise<MailDomainProvisionRow | null>;
}

export interface MailDomainTxScope extends AuditedScope {
  readonly mailDomains: MailDomainStore;
  readonly mailDomainProvisions: MailDomainProvisionStore;
}
