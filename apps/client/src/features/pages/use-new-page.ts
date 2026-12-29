"use client";

import { DEFAULT_PAGE_KIND, type PageKind } from "@khizana/shared/host";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { newPagePath } from "@/lib/routes";
import { useCreatePage } from "./hooks";
import { rememberLastSpace } from "./last-space";

export interface NewPageAction {
  /** Creates an empty page of `kind` under `parentId` and opens it to edit. */
  readonly create: (parentId: string, kind?: PageKind) => void;
  readonly isPending: boolean;
}

/** A new page is made at once, with no form: the api fills in an empty body for its kind. */
export function useNewPage(spaceId: string): NewPageAction {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const mutation = useCreatePage(workspace.id, spaceId);

  function create(parentId: string, kind: PageKind = DEFAULT_PAGE_KIND) {
    if (mutation.isPending) return;
    rememberLastSpace(workspace.id, spaceId);
    mutation.mutate(
      { parentId, kind },
      { onSuccess: (page) => router.push(newPagePath(workspace.slug, page.id)) },
    );
  }

  return { create, isPending: mutation.isPending };
}
