import type { HostPermission } from "@khizana/shared/host";
import type { MiniApp } from "../mini-app";

export const PORT_PERMISSIONS = {
  filesRead: "files.read",
  filesWrite: "files.write",
  schedulerWrite: "scheduler.write",
  eventsPublish: "events.publish",
  remindersWrite: "reminders.write",
  aiJudge: "ai.judge",
  spacesWrite: "spaces.write",
  emailReceive: "email.receive",
  emailSend: "email.send",
} as const satisfies Record<string, HostPermission>;

export function declaresAny(app: MiniApp, permissions: readonly HostPermission[]): boolean {
  const { required, optional } = app.manifest.permissions;
  const declared: readonly HostPermission[] = [...required, ...optional];
  return permissions.some((permission) => declared.includes(permission));
}
