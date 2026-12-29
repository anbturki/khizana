export const APP_DATA_KINDS = [
  "records",
  "search_documents",
  "outgoing_links",
  "incoming_links",
  "files",
  "mail_domains",
] as const;
export type AppDataKind = (typeof APP_DATA_KINDS)[number];

export interface AppDataScope {
  readonly workspaceId: string;
  readonly app: string;
}

/** One kind of data an app keeps through the host, removed when an owner purges the app. */
export interface AppDataPurger {
  readonly kind: AppDataKind;
  /** Removes up to about `limit` items of the app in the workspace; 0 once none is left. */
  purgeBatch(scope: AppDataScope, limit: number, now: Date): Promise<number>;
}
