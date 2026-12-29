import type { JsonValue } from "@anbase/errors";
import type { AuditedScope } from "../../audit/core/run-audited";

export interface ImportRunKey {
  readonly workspaceId: string;
  readonly app: string;
  readonly importer: string;
  readonly contentSha256: string;
}

export interface ImportRun extends ImportRunKey {
  readonly itemCount: number;
  readonly result: JsonValue;
  readonly importedBy: string | null;
}

export interface ImportRunRepository {
  find(key: ImportRunKey): Promise<ImportRun | null>;
  /** False when a run with the same key already exists; the first one stays. */
  save(run: ImportRun): Promise<boolean>;
}

export interface TransferTxScope extends AuditedScope {
  readonly runs: ImportRunRepository;
}
