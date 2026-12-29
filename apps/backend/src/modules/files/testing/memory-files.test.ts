import { workspaces } from "../../shared/testing/workspaces";
import { describeFileStoreContract } from "../core/file-repository.contract";
import { createMemoryFileStore } from "./memory-files";

describeFileStoreContract("memory", async (work) => {
  const store = createMemoryFileStore();
  await work({ files: store.files, usage: store.usage, workspaces: async () => workspaces() });
});
