import type { WritableObjectStore } from "@anbase/storage";
import type { BackupTargetKind } from "@khizana/shared/host";
import type { BackupTarget } from "../application/backup-target";
import type { BackupEnv } from "./backup-env";
import { createS3BackupTarget } from "./s3-target";

export interface BackupTargetDeps {
  readonly env: BackupEnv;
  /** The backup bucket, never the uploads bucket. */
  readonly bucket: WritableObjectStore;
}

type TargetFactory = (deps: BackupTargetDeps) => BackupTarget;

// Every kind needs an entry, so a new kind fails the typecheck until its adapter is listed.
const TARGET_FACTORIES: { readonly [K in BackupTargetKind]: TargetFactory } = {
  s3: ({ bucket }) => createS3BackupTarget(bucket),
};

/** The targets the environment names, built once at the composition root. */
export function backupTargets(deps: BackupTargetDeps): readonly BackupTarget[] {
  return deps.env.targets.map((kind) => TARGET_FACTORIES[kind](deps));
}
