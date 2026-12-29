import type { AuditedScope } from "../../audit/core/run-audited";

export interface ReminderKey {
  readonly workspaceId: string;
  readonly userId: string;
  readonly app: string;
  readonly key: string;
}

export interface ReminderSetting extends ReminderKey {
  readonly enabled: boolean;
  readonly timeOfDay: string;
  readonly nextFireAt: Date | null;
}

export interface ReminderRepository {
  /** Null when the member never chose one. */
  timeZoneOf(userId: string): Promise<string | null>;
  setTimeZone(userId: string, timeZone: string): Promise<void>;
  find(key: ReminderKey): Promise<ReminderSetting | null>;
  listForMember(workspaceId: string, userId: string): Promise<readonly ReminderSetting[]>;
  /** Every reminder of the member across workspaces, for a time zone change. */
  listForUser(userId: string): Promise<readonly ReminderSetting[]>;
  /** Insert or replace the member's setting for this reminder. */
  save(setting: ReminderSetting): Promise<void>;
  /** Enabled reminders whose next fire is at or before `now`, oldest first; used by the sweep across workspaces. */
  due(now: Date, limit: number): Promise<readonly ReminderSetting[]>;
  /** Moves the next fire only while it still equals `expected`; false means another sweep took it. */
  advance(key: ReminderKey, expected: Date, next: Date | null): Promise<boolean>;
  markSatisfied(key: ReminderKey, localDate: string): Promise<void>;
  isSatisfied(key: ReminderKey, localDate: string): Promise<boolean>;
}

export interface ReminderScope extends AuditedScope {
  readonly reminders: ReminderRepository;
}
