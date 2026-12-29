import { redirect } from "next/navigation";
import { settingsHref } from "@/features/settings/sections";

export default async function MembersPage({ params }: PageProps<"/[workspace]/settings/members">) {
  const { workspace } = await params;
  redirect(settingsHref(workspace, "members"));
}
