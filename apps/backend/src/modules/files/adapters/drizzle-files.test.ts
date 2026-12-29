import { inRolledBackTransaction, seedWorkspaces } from "../../shared/testing/host-database";
import { describeFileStoreContract } from "../core/file-repository.contract";
import { createDrizzleFileRepository, createDrizzleFileUsageRepository } from "./drizzle-files";

describeFileStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      files: createDrizzleFileRepository(exec),
      usage: createDrizzleFileUsageRepository(exec),
      workspaces: () => seedWorkspaces(exec),
    }),
  ),
);
