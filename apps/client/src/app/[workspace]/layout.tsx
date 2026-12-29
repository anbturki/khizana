import { HydrationBoundary } from "@tanstack/react-query";
import { notFound, redirect } from "next/navigation";
import { BundledOpenerProvider } from "@/components/apps/bundled-opener-provider";
import { catalogKeys, installationKeys } from "@/features/apps/keys";
import { fetchWorkspace, listWorkspaces, workspaceForUser } from "@/features/workspaces/server";
import { WorkspaceProvider } from "@/features/workspaces/workspace-context";
import { signInPath, workspacePath } from "@/lib/routes";
import { prefetchState } from "@/lib/server/prefetch";
import { getSignedInUser } from "@/lib/server/session";

export default async function WorkspaceLayout({
  params,
  children,
  app,
}: LayoutProps<"/[workspace]">) {
  const { workspace: slug } = await params;
  // The three api calls do not depend on each other, so they run together; membership is checked after.
  const [user, workspaces, fullWorkspace] = await Promise.all([
    getSignedInUser(),
    listWorkspaces(),
    fetchWorkspace(slug),
  ]);
  if (user === null) redirect(signInPath(workspacePath(slug)));

  const workspace = workspaceForUser(slug, user.id, fullWorkspace);
  if (workspace === null) notFound();

  // The shell and every page read the app list. A page is hydrated after the shell has asked, which
  // is too late for the server render, so the list comes with the layout.
  const state = await prefetchState([
    { key: catalogKeys.all, path: "/api/apps" },
    {
      key: installationKeys.detail(workspace.id),
      path: `/api/workspaces/${encodeURIComponent(workspace.id)}/installations`,
    },
  ]);

  return (
    <WorkspaceProvider value={{ workspace, workspaces, user }}>
      <HydrationBoundary state={state}>
        <BundledOpenerProvider>
          {children}
          {app}
        </BundledOpenerProvider>
      </HydrationBoundary>
    </WorkspaceProvider>
  );
}
