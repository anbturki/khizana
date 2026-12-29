import type { ActorKind, AgentIdentity } from "@khizana/shared/host";

export interface Actor {
  readonly kind: ActorKind;
  readonly id: string;
  readonly userId: string | null;
  readonly label: string;
  /** Set on MCP calls whose client reported its name. */
  readonly agent?: AgentIdentity;
}
