import type { AppDataPurger } from "../../shared/app-data-purger";
import type { FileMaintenance } from "./use-case-types";

export function createFilePurger(maintenance: FileMaintenance): AppDataPurger {
  return { kind: "files", purgeBatch: maintenance.retireForApp };
}
