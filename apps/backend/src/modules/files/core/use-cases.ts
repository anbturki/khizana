import { createAppFileUseCases } from "./app-files";
import type { FileUseCaseDeps } from "./file-deps";
import { createFileMaintenance } from "./file-maintenance";
import { createFileStore } from "./file-store";
import { createMemberFileUseCases } from "./member-files";
import type { AppFileUseCases, FileMaintenance, FileUseCases } from "./use-case-types";

export type { FileUseCaseDeps } from "./file-deps";

export interface FileModule {
  readonly member: FileUseCases;
  readonly app: AppFileUseCases;
  readonly maintenance: FileMaintenance;
}

export function createFileUseCases(deps: FileUseCaseDeps): FileModule {
  const store = createFileStore(deps);
  return {
    member: createMemberFileUseCases(deps, store),
    app: createAppFileUseCases(deps, store),
    maintenance: createFileMaintenance(deps, store),
  };
}
