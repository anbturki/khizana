import { redirect } from "next/navigation";
import { settingsHref } from "@/features/settings/sections";

export default async function SettingsPage({ params }: PageProps<"/[workspace]/settings">) {
  const { workspace } = await params;
  redirect(settingsHref(workspace, "general"));
}
