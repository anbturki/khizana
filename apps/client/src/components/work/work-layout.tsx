import { WORK_APP_ID } from "@khizana/mini-app-work";
import { HydrationBoundary } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { catalogKeys, installationKeys } from "@/features/apps/keys";
import { WORK_READS, workReadKey } from "@/features/work/keys";
import { workspaceIdForSlug } from "@/features/workspaces/server";
import { prefetchState } from "@/lib/server/prefetch";
import { WorkFrame } from "./work-frame";

/** Every Work page's frame: the lists each screen starts from are asked for before the first paint. */
export async function WorkLayout({ slug, children }: { slug: string; children: ReactNode }) {
  const id = await workspaceIdForSlug(slug);
  const workspace = id === null ? null : `/api/workspaces/${encodeURIComponent(id)}`;
  const app = `${workspace}/apps/${WORK_APP_ID}`;
  const state = await prefetchState(
    id === null
      ? []
      : [
          { key: catalogKeys.all, path: "/api/apps" },
          { key: installationKeys.detail(id), path: `${workspace}/installations` },
          { key: workReadKey(id, WORK_READS.projects), path: `${app}/projects` },
          { key: workReadKey(id, WORK_READS.areas), path: `${app}/areas` },
          { key: workReadKey(id, WORK_READS.views), path: `${app}/views` },
        ],
  );
  return (
    <HydrationBoundary state={state}>
      <WorkFrame>{children}</WorkFrame>
    </HydrationBoundary>
  );
}
