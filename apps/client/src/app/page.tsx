import { redirect } from "next/navigation";
import { NoWorkspace } from "@/components/workspaces/no-workspace";
import { homeWorkspace } from "@/features/workspaces/model";
import { listWorkspaces } from "@/features/workspaces/server";
import { SIGN_IN_PATH, workspacePath } from "@/lib/routes";
import { getSignedInUser } from "@/lib/server/session";

export default async function Home() {
  const user = await getSignedInUser();
  if (user === null) redirect(SIGN_IN_PATH);
  const home = homeWorkspace(await listWorkspaces(), user.id);
  if (home !== null) redirect(workspacePath(home.slug));
  return (
    <main className="flex flex-1 flex-col">
      <NoWorkspace />
    </main>
  );
}
