import { DATA_TRANSFER_LIMITS, TRANSFER_ID_PATTERN } from "@khizana/shared/host";
import type { ManifestTransfer } from "../manifest";
import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";

const READ_ACCESS = "read";
const WRITE_ACCESS = "write";

interface TransferCheck {
  readonly kind: "imports" | "exports";
  readonly transfers: readonly ManifestTransfer[];
  readonly access: typeof READ_ACCESS | typeof WRITE_ACCESS;
}

function checkTransfers(app: MiniApp, issues: IssueList, check: TransferCheck): void {
  const at = `${app.manifest.id}.dataTransfer.${check.kind}`;
  for (const transfer of check.transfers) {
    if (!TRANSFER_ID_PATTERN.test(transfer.id) || transfer.label.trim() === "") {
      issues.add(at, "A transfer has a lowercase underscore id and a label.");
    }
    const operation = app.operations.find((candidate) => candidate.spec.id === transfer.operation);
    if (operation === undefined) {
      issues.add(
        at,
        `Transfer ${transfer.id} names operation ${transfer.operation}, which the app does not define.`,
      );
    } else if (operation.spec.access !== check.access) {
      issues.add(at, `Transfer ${transfer.id} needs an operation with ${check.access} access.`);
    }
  }
  for (const duplicate of findDuplicates(check.transfers.map((transfer) => transfer.id))) {
    issues.add(at, `Transfer id ${duplicate} is declared more than once.`);
  }
}

export function checkDataTransfer(app: MiniApp, issues: IssueList): void {
  const { dataTransfer } = app.manifest;
  if (dataTransfer === undefined) return;
  const total = dataTransfer.imports.length + dataTransfer.exports.length;
  if (total > DATA_TRANSFER_LIMITS.perAppMax) {
    issues.add(
      `${app.manifest.id}.dataTransfer`,
      `An app declares at most ${DATA_TRANSFER_LIMITS.perAppMax} transfers.`,
    );
  }
  checkTransfers(app, issues, {
    kind: "imports",
    transfers: dataTransfer.imports,
    access: WRITE_ACCESS,
  });
  checkTransfers(app, issues, {
    kind: "exports",
    transfers: dataTransfer.exports,
    access: READ_ACCESS,
  });
}
