export interface ValidationOptions {
  /** The host's own cron parser, so the SDK needs none; without it a cron goes unchecked. */
  readonly validCron?: (cron: string) => boolean;
}
