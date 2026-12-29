"use client";

import { useSyncExternalStore } from "react";
import { mcpServerUrl } from "@/lib/mcp-config";

const noSubscription = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => null;

/** The MCP server URL agents connect to; null during the server render. */
export function useMcpServerUrl(): string | null {
  const origin = useSyncExternalStore(noSubscription, browserOrigin, serverOrigin);
  if (origin === null) return null;
  return mcpServerUrl(origin);
}
