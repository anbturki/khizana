import { createMemoryObjectStore } from "../../shared/testing/memory-object-store";
import { createS3BackupTarget, dailyPrefix } from "../adapters/s3-target";
import { backupTargetContract } from "./backup-target.contract";

backupTargetContract("s3", () => {
  const bucket = createMemoryObjectStore();
  return {
    target: createS3BackupTarget(bucket),
    holds: async (ref, path) => bucket.bytesAt(`${dailyPrefix(ref)}${path}`) !== null,
  };
});
