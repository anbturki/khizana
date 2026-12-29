export interface DeclaredReminder {
  readonly app: string;
  readonly key: string;
  readonly label: string;
  readonly defaultTimeOfDay: string;
}

/** What installed apps declare as data; the host never asks an app at fire time. */
export interface ReminderCatalog {
  declaredFor(apps: readonly string[]): Promise<readonly DeclaredReminder[]>;
}
