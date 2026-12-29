import type { PushTarget } from "./push-transport";

export interface NewPushSubscription extends PushTarget {
  readonly workspaceId: string;
  readonly userId: string;
  readonly userAgent: string | null;
}

export interface PushSubscriptionRow extends NewPushSubscription {
  readonly id: string;
  readonly createdAt: Date;
  readonly lastSuccessAt: Date | null;
  readonly failureCount: number;
}

export interface PushSubscriptionStore {
  /**
   * Inserts, or updates the row holding the same endpoint for the same workspace and user. Null
   * when another workspace or user holds the endpoint, which is left unchanged.
   */
  save(subscription: NewPushSubscription): Promise<PushSubscriptionRow | null>;
  /** Oldest first. */
  listFor(workspaceId: string, userId: string): Promise<readonly PushSubscriptionRow[]>;
  /** False when the member holds no subscription with this id. */
  removeOwn(workspaceId: string, userId: string, id: string): Promise<boolean>;
  remove(id: string): Promise<void>;
  recordSuccess(id: string, at: Date): Promise<void>;
  recordFailure(id: string): Promise<void>;
}
