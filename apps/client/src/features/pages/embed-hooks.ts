"use client";

import { ApiError } from "@anbase/query";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useApiQuery } from "@/lib/query";
import {
  type Embedder,
  type EmbedGoneCode,
  type EmbedResolution,
  embedApi,
  embedGoneCode,
} from "./embed-api";
import { pageKeys } from "./hooks";

const EMBED = "embed";
const EMBEDDED_IN = "embedded-in";
export const EMBED_GONE = "gone";

export interface GoneEmbed {
  readonly state: typeof EMBED_GONE;
  readonly code: EmbedGoneCode;
}

/** What one saved embed shows, or why its pinned version or target is gone. */
export type EmbedLoad = EmbedResolution | GoneEmbed;

export interface EmbedQuery {
  readonly workspaceId: string;
  readonly hostPageId: string;
  readonly blockId: string;
  /** The host's saved version; a new save resolves the embed again. */
  readonly docVersion: number;
  /** False while the block is not saved yet: the api cannot resolve it. */
  readonly enabled: boolean;
}

async function loadEmbed(query: EmbedQuery): Promise<EmbedLoad> {
  const response = await embedApi.resolve(query.workspaceId, query.hostPageId, query.blockId);
  if (response.data !== null) return response.data;
  const code = embedGoneCode(response);
  if (code !== null) return { state: EMBED_GONE, code };
  throw new ApiError("The embed could not be loaded.", { status: response.error?.status });
}

export function useEmbed(query: EmbedQuery) {
  return useQuery({
    queryKey: [...pageKeys.detail(query.hostPageId), EMBED, query.blockId, query.docVersion],
    queryFn: () => loadEmbed(query),
    enabled: query.enabled,
    placeholderData: keepPreviousData,
  });
}

/** The docs that embed a page, as far as the member may open them. */
export function useEmbeddedIn(workspaceId: string, pageId: string) {
  return useApiQuery<{ readonly data: readonly Embedder[] }>({
    queryKey: [...pageKeys.detail(pageId), EMBEDDED_IN],
    queryFn: () => embedApi.embeddedIn(workspaceId, pageId),
  });
}
