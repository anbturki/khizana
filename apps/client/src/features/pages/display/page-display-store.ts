import type { StoredDisplay } from "./page-display";

/** Where display settings live. Device storage today; a synced store can replace it later. */
export interface PageDisplayStore {
  /** The same object until the settings change, as `useSyncExternalStore` requires. */
  readonly read: () => StoredDisplay;
  readonly write: (next: StoredDisplay) => void;
  /** Calls back on every change, from this tab or another one. */
  readonly subscribe: (listener: () => void) => () => void;
}
