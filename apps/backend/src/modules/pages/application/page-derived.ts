import type { PageKind } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import type { KindContent } from "./page-kinds/page-kind-port";

/** What a page's derived data is built from: its title and body as just saved. */
export interface DerivedSource {
  readonly id: string;
  readonly title: string;
  readonly kind: PageKind;
  readonly doc: KindContent;
  readonly updatedAt: Date;
}

/**
 * The host data that follows a page's content: mentions in the link graph, the search document
 * and the files its blocks show. The use case calls it after each committed write.
 */
export interface PageDerivedData {
  saved(ctx: CallContext, source: DerivedSource): Promise<void>;
  archived(ctx: CallContext, pageIds: readonly string[]): Promise<void>;
  restored(ctx: CallContext, sources: readonly DerivedSource[]): Promise<void>;
}
