import type {
  CardTone,
  EmbedBlockType,
  RESOLVE_ACCESS,
  ResourceRef,
  WorkspaceRole,
} from "@khizana/shared/host";
import type { Actor } from "./actor";
import type { MiniAppRecordReader } from "./ports";

export interface ResolveContext {
  readonly workspaceId: string;
  readonly actor: Actor;
  readonly role: WorkspaceRole;
  readonly requestId: string;
}

/** What one app's resolver sees: the caller, plus that app's own workspace records to read. */
export interface AppResolveContext extends ResolveContext {
  readonly records: MiniAppRecordReader;
}

export interface ReferenceCardStatus {
  readonly label: string;
  readonly tone: CardTone;
}

export interface ReferenceCard {
  readonly title: string;
  readonly subtitle?: string;
  readonly iconKey?: string;
  readonly status?: ReferenceCardStatus;
  readonly href: `/${string}`;
  readonly updatedAt?: string;
}

interface Forbidden {
  readonly access: typeof RESOLVE_ACCESS.forbidden;
}

interface NotFound {
  readonly access: typeof RESOLVE_ACCESS.notFound;
}

export type ResolveResult =
  | {
      readonly ref: ResourceRef;
      readonly access: typeof RESOLVE_ACCESS.granted;
      readonly card: ReferenceCard;
    }
  | ({ readonly ref: ResourceRef } & Forbidden)
  | ({ readonly ref: ResourceRef } & NotFound);

export interface ReferenceResolver {
  resolve(ctx: AppResolveContext, refs: readonly ResourceRef[]): Promise<readonly ResolveResult[]>;
  /** Required when the manifest declares capability `match`. */
  match?(ctx: AppResolveContext, input: string): Promise<ResourceRef | null>;
}

export interface EmbedBlock {
  readonly type: EmbedBlockType;
  readonly text?: string;
  readonly items?: readonly string[];
}

export type EmbedResult =
  | {
      readonly access: typeof RESOLVE_ACCESS.granted;
      readonly card: ReferenceCard;
      readonly blocks: readonly EmbedBlock[];
      readonly truncated: boolean;
    }
  | Forbidden
  | NotFound;

export interface ReferenceEmbedder {
  embed(ctx: AppResolveContext, ref: ResourceRef, maxBlocks: number): Promise<EmbedResult>;
}
