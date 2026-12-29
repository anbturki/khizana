"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { TaskRead } from "@/features/work/api";
import { useMemberName } from "@/features/workspaces/use-member-name";
import { SectionTitle } from "./screen";

type History = NonNullable<TaskRead["history"]>;

export function TaskHistory({ history }: { history: History }) {
  const t = useTranslations("work.history");
  const format = useFormatter();
  const memberName = useMemberName();
  if (history.length === 0) return null;
  return (
    <section className="flex flex-col gap-1.5">
      <SectionTitle>{t("title")}</SectionTitle>
      <ol className="flex flex-col gap-1 text-xs">
        {history.map((entry) => (
          <li
            className="flex flex-wrap gap-x-2 text-muted-foreground"
            key={`${entry.at}-${entry.by}`}
          >
            <time dateTime={entry.at}>
              {format.dateTime(new Date(entry.at), { dateStyle: "medium", timeStyle: "short" })}
            </time>
            <span>{memberName(entry.by).name ?? t("someone")}</span>
            <span className="text-foreground">{entry.fields.join(", ")}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
