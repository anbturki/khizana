import type { MiniApp } from "../mini-app";
import type { IssueList } from "./issues";
import { declaresAny, PORT_PERMISSIONS } from "./port-permissions";

export function checkMailReceiver(app: MiniApp, issues: IssueList): void {
  const { id } = app.manifest;
  const receives = declaresAny(app, [PORT_PERMISSIONS.emailReceive]);
  if (receives && app.mailReceiver === undefined) {
    issues.add(`${id}.mailReceiver`, "Permission email.receive needs a mail receiver.");
  }
  if (!receives && app.mailReceiver !== undefined) {
    issues.add(`${id}.mailReceiver`, "A mail receiver needs permission email.receive.");
  }
}
