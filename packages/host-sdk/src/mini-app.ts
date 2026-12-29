import type { Logger } from "@anbase/logger";
import type { HostPermission } from "@khizana/shared/host";
import type { EventSubscriber, Job } from "./job";
import type { MailReceiver } from "./mail";
import type { MiniAppManifest } from "./manifest";
import type { Operation } from "./operation";
import type { ReferenceEmbedder, ReferenceResolver } from "./references";

export const HOST_SDK_VERSION = "0.1.0";

export interface MiniAppInfrastructure {
  readonly logger: Logger;
  readonly clock: () => Date;
}

export interface MiniApp<
  R extends HostPermission = HostPermission,
  P extends HostPermission = HostPermission,
> {
  readonly manifest: MiniAppManifest<R, P>;
  readonly operations: readonly Operation<R, P>[];
  /** Required when the manifest declares resource kinds. */
  readonly resolver: ReferenceResolver | null;
  /** Required with capability `embed`. */
  readonly embedder: ReferenceEmbedder | null;
  /** Required with permission `scheduler.write`. */
  readonly jobs?: readonly Job<R, P>[];
  /** Exactly one per entry in the manifest's `events.subscribes`. */
  readonly subscribers?: readonly EventSubscriber<R, P>[];
  /** Required with permission `email.receive`, and only with it. */
  readonly mailReceiver?: MailReceiver<R, P>;
}

export type MiniAppFactory<R extends HostPermission, P extends HostPermission> = (
  infra: MiniAppInfrastructure,
) => MiniApp<R, P>;

export function defineMiniApp<const R extends HostPermission, const P extends HostPermission>(
  factory: MiniAppFactory<R, P>,
): MiniAppFactory<R, P> {
  return factory;
}
