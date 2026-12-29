import type { Logger } from "@anbase/logger";
import type { WritableObjectStore } from "@anbase/storage";
import type { HostLimits } from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";
import type { RunDispatcher } from "../../jobs/core/use-case-types";
import type { GuardedResolver } from "../../references/core/guarded-resolve";
import type { ResolverRegistry } from "../../references/core/resolver-registry-port";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type {
  FileAppPolicy,
  FileRepository,
  FileTxScope,
  FileUsageRepository,
} from "./file-repository";

export interface FileUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly policy: FileAppPolicy;
  readonly registry: Pick<ResolverRegistry, "resourceKind">;
  readonly guarded: Pick<GuardedResolver, "cards">;
  /** Reads outside a transaction. */
  readonly files: FileRepository;
  readonly usage: FileUsageRepository;
  readonly uow: UnitOfWork<FileTxScope>;
  readonly objectStore: WritableObjectStore;
  readonly dispatcher: RunDispatcher;
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
  readonly limits: HostLimits;
  readonly logger: Logger;
  /** The web app's origin: every file link is a published path there. */
  readonly webOrigin: string;
}
