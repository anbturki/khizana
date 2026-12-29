import { workManifest } from "@khizana/mini-app-work";
import type { Metadata } from "next";
import { WorkRouteBody } from "@/components/work/work-route-body";
import { WORK_ROUTE } from "@/features/work/routes";

export const metadata: Metadata = { title: workManifest.name };

export default function WorkPage() {
  return <WorkRouteBody route={{ kind: WORK_ROUTE.home }} />;
}
