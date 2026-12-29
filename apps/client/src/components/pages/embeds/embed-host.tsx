"use client";

import { createContext, useContext } from "react";

/** The doc page an embed sits in, as its last save left it. */
export interface EmbedHost {
  readonly workspaceId: string;
  readonly hostPageId: string;
  readonly docVersion: number;
  /** Embed block ids in the saved body; any other embed is new and cannot be resolved yet. */
  readonly savedBlockIds: ReadonlySet<string>;
  readonly editable: boolean;
}

const EmbedHostContext = createContext<EmbedHost | null>(null);

export const EmbedHostProvider = EmbedHostContext.Provider;

export function useEmbedHost(): EmbedHost {
  const host = useContext(EmbedHostContext);
  if (host === null) throw new Error("An embed is drawn outside a page editor.");
  return host;
}
