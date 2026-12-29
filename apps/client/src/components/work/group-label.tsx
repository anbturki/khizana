"use client";

import { PRIORITIES, STATUS_CATEGORIES, type TaskGroupBy } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { TASK_GROUP_BY } from "@/features/work/closed-sets";
import { useMemberName } from "@/features/workspaces/use-member-name";

/** The heading of one group: a closed-set value in words, a member by name, else the value. */
export function GroupLabel({ by, value }: { by: TaskGroupBy; value: string | null }) {
  const t = useTranslations("work");
  const memberName = useMemberName();
  if (value === null) return <span>{t("group.none")}</span>;
  const category = STATUS_CATEGORIES.find((member) => member === value);
  if (by === TASK_GROUP_BY.category && category !== undefined) {
    return <span>{t(`category.${category}`)}</span>;
  }
  const priority = PRIORITIES.find((member) => member === value);
  if (by === TASK_GROUP_BY.priority && priority !== undefined) {
    return <span>{t(`priority.${priority}`)}</span>;
  }
  if (by === TASK_GROUP_BY.assignee) {
    return <span>{memberName(value).name ?? t("group.unknownMember")}</span>;
  }
  return <span className="truncate">{value}</span>;
}
