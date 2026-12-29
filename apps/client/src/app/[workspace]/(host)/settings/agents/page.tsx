import { redirect } from "next/navigation";
import { settingsHref } from "@/features/settings/sections";

export default async function AgentsPage({ params }: PageProps<"/[workspace]/settings/agents">) {
  const { workspace } = await params;
  redirect(settingsHref(workspace, "agents"));
}
