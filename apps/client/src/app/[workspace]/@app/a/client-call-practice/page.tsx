import { PRACTICE_APP_ID } from "@khizana/mini-app-client-call-practice";
import { HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { PracticeFrame } from "@/components/practice/practice-frame";
import { practiceKeys } from "@/features/practice/keys";
import { workspaceIdForSlug } from "@/features/workspaces/server";
import { prefetchState } from "@/lib/server/prefetch";

export const metadata: Metadata = { title: "Client Call Practice" };

export default async function ClientCallPracticePage({
  params,
}: PageProps<"/[workspace]/a/client-call-practice">) {
  const { workspace: slug } = await params;
  const id = await workspaceIdForSlug(slug);
  const workspace = id === null ? null : `/api/workspaces/${encodeURIComponent(id)}`;
  const app = `${workspace}/apps/${PRACTICE_APP_ID}`;
  const state = await prefetchState(
    id === null
      ? []
      : [
          { key: practiceKeys.detail(`${id}:library`), path: `${app}/exports/calls` },
          { key: practiceKeys.detail(`${id}:today`), path: `${app}/today` },
          { key: practiceKeys.detail(`${id}:progress`), path: `${app}/progress` },
        ],
  );
  return (
    <HydrationBoundary state={state}>
      <PracticeFrame />
    </HydrationBoundary>
  );
}
