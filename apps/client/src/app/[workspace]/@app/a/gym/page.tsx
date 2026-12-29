import { GYM_APP_ID, gymManifest } from "@khizana/mini-app-gym";
import { HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { GymFrame } from "@/components/gym/gym-frame";
import { GYM_LISTS, gymListKey } from "@/features/gym/keys";
import { workspaceIdForSlug } from "@/features/workspaces/server";
import { prefetchState } from "@/lib/server/prefetch";

export const metadata: Metadata = { title: gymManifest.name };

// Today is left to the browser: it is asked for with the member's local date.
export default async function GymPage({ params }: PageProps<"/[workspace]/a/gym">) {
  const { workspace: slug } = await params;
  const id = await workspaceIdForSlug(slug);
  const workspace = id === null ? null : `/api/workspaces/${encodeURIComponent(id)}`;
  const app = `${workspace}/apps/${GYM_APP_ID}`;
  const state = await prefetchState(
    id === null
      ? []
      : [
          { key: gymListKey(id, GYM_LISTS.plans), path: `${app}/plans` },
          {
            key: gymListKey(id, GYM_LISTS.exercises),
            path: `${app}/exercises`,
            query: { includeArchived: "true" },
          },
          { key: gymListKey(id, GYM_LISTS.muscleGroups), path: `${app}/muscle_groups` },
        ],
  );
  return (
    <HydrationBoundary state={state}>
      <GymFrame />
    </HydrationBoundary>
  );
}
