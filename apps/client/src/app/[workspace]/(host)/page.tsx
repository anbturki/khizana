import { HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HomeScreen } from "@/components/widgets/home-screen";
import { ACTIVITY_PAGE_SIZE } from "@/features/activity/api";
import { activityKeys } from "@/features/activity/keys";
import { connectionKeys } from "@/features/agents/keys";
import { layoutKey } from "@/features/home/widget-keys";
import { workspaceIdForSlug } from "@/features/workspaces/server";
import { prefetchState } from "@/lib/server/prefetch";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: t("title") };
}

export default async function HomePage({ params }: PageProps<"/[workspace]">) {
  const { workspace: slug } = await params;
  const id = await workspaceIdForSlug(slug);
  const base = id === null ? null : `/api/workspaces/${encodeURIComponent(id)}`;
  const state = await prefetchState(
    id === null || base === null
      ? []
      : [
          {
            key: activityKeys.detail(id),
            path: `${base}/activity`,
            query: { limit: String(ACTIVITY_PAGE_SIZE) },
            infinite: true,
          },
          { key: connectionKeys.detail(id), path: `${base}/mcp-connections` },
          { key: layoutKey(id), path: `${base}/home-widgets` },
        ],
  );
  return (
    <HydrationBoundary state={state}>
      <HomeScreen />
    </HydrationBoundary>
  );
}
