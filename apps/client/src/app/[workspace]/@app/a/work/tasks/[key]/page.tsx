import { workManifest } from "@khizana/mini-app-work";
import type { Metadata } from "next";
import { WorkRouteBody } from "@/components/work/work-route-body";
import { WORK_ROUTE } from "@/features/work/routes";

export async function generateMetadata({
  params,
}: PageProps<"/[workspace]/a/work/tasks/[key]">): Promise<Metadata> {
  const { key } = await params;
  return { title: `${key} - ${workManifest.name}` };
}

export default async function WorkTaskPage({
  params,
}: PageProps<"/[workspace]/a/work/tasks/[key]">) {
  const { key } = await params;
  return <WorkRouteBody route={{ kind: WORK_ROUTE.task, key: key.toUpperCase() }} />;
}
