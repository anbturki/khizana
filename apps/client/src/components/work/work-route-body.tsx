"use client";

import { useSearchParams } from "next/navigation";
import { readScreen, WORK_SCREEN, type WorkScreen } from "@/features/work/params";
import { WORK_ROUTE, type WorkRoute } from "@/features/work/routes";
import { MilestonePage } from "./milestone-page";
import { ProjectPage } from "./project-page";
import { ProjectsScreen } from "./projects-screen";
import { TaskPage } from "./task-page";
import { TasksScreen } from "./tasks-screen";
import { ViewsScreen } from "./views-screen";

/** The page one Work route renders, inside the layout's menu. */
export function WorkRouteBody({ route }: { route: WorkRoute }) {
  const screen = readScreen(useSearchParams());
  switch (route.kind) {
    case WORK_ROUTE.task:
      return <TaskPage taskKey={route.key} />;
    case WORK_ROUTE.project:
      return <ProjectPage projectId={route.id} />;
    case WORK_ROUTE.milestone:
      return <MilestonePage milestoneId={route.id} />;
    case WORK_ROUTE.home:
      return <HomeScreen screen={screen} />;
  }
}

function HomeScreen({ screen }: { screen: WorkScreen }) {
  switch (screen) {
    case WORK_SCREEN.tasks:
      return <TasksScreen />;
    case WORK_SCREEN.projects:
      return <ProjectsScreen />;
    case WORK_SCREEN.views:
      return <ViewsScreen />;
  }
}
