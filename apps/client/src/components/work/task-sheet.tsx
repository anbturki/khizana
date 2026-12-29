"use client";

import { useTranslations } from "next-intl";
import { Panel } from "./panel";
import { TaskDetail } from "./task-detail";

/** `?task=PRS-12`: a full-height sheet on a phone, a dialog on a wider screen. */
export function TaskSheet({ taskKey, onClose }: { taskKey: string; onClose: () => void }) {
  const t = useTranslations("work.task");
  return (
    <Panel hideTitle onClose={onClose} title={t("titleFor", { key: taskKey })} wide>
      <TaskDetail inOverlay onDeleted={onClose} taskKey={taskKey} />
    </Panel>
  );
}
