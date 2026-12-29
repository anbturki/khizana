"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { SignedInUser } from "@/lib/server/session";
import type { CurrentWorkspace, WorkspaceSummary } from "./model";

export interface WorkspaceContextValue {
  readonly workspace: CurrentWorkspace;
  readonly workspaces: readonly WorkspaceSummary[];
  readonly user: SignedInUser;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  value,
  children,
}: {
  value: WorkspaceContextValue;
  children: ReactNode;
}) {
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

/** The workspace the URL names, resolved server-side against the user's memberships. */
export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (value === null) throw new Error("useWorkspace must be used inside a workspace page.");
  return value;
}
