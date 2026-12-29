export interface LinkCodes {
  /** Unguessable and short enough for a Telegram deep-link parameter. */
  generate(): string;
  /** The only form a code is stored in. */
  digest(code: string): Promise<string>;
  isWellFormed(code: string): boolean;
}
