"use client";

import { Button } from "@anbase/components";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { workBasePath } from "@/features/work/routes";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { Screen } from "./screen";
import { TaskDetail } from "./task-detail";

/** `/a/work/tasks/PRS-12`: the task on its own page, where reference cards link. */
export function TaskPage({ taskKey }: { taskKey: string }) {
  const t = useTranslations("work.task");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const base = workBasePath(workspace.slug);
  return (
    <Screen>
      <Button asChild className="self-start" size="sm" variant="ghost">
        <Link href={base}>
          <ArrowLeft aria-hidden />
          {t("back")}
        </Link>
      </Button>
      <TaskDetail inOverlay={false} onDeleted={() => router.push(base)} taskKey={taskKey} />
    </Screen>
  );
}
