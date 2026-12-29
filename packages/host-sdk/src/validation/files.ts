import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";
import { declaresAny, PORT_PERMISSIONS } from "./port-permissions";

// RFC 6838 section 4.2 restricted-name, lowercase only so matching needs no case folding.
const MEDIA_NAME = "[a-z0-9][a-z0-9!#$&^_.+-]{0,126}";
const ACCEPT_PATTERN = new RegExp(`^${MEDIA_NAME}/(${MEDIA_NAME}|\\*)$`);
const FILE_PERMISSIONS = [PORT_PERMISSIONS.filesRead, PORT_PERMISSIONS.filesWrite] as const;

export function checkFiles(app: MiniApp, issues: IssueList): void {
  const { id, files } = app.manifest;
  const at = `${id}.files.accept`;
  const accept = files?.accept ?? [];
  for (const type of accept) {
    if (!ACCEPT_PATTERN.test(type)) {
      issues.add(at, `${type} is not a lowercase type/subtype or type/*.`);
    }
  }
  for (const duplicate of findDuplicates(accept)) {
    issues.add(at, `${duplicate} is listed more than once.`);
  }
  if (declaresAny(app, FILE_PERMISSIONS) && !accept.length) {
    issues.add(at, "Permission files.read or files.write needs at least one accepted type.");
  }
}
