import type { AppDataPurger } from "../../shared/app-data-purger";
import type { RecordRepository } from "./record-store";

export function createRecordPurger(records: RecordRepository): AppDataPurger {
  return {
    kind: "records",
    purgeBatch: ({ workspaceId, app }, limit) => records.removeBatchForApp(workspaceId, app, limit),
  };
}
