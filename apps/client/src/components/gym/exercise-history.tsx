"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useExerciseHistory } from "@/features/gym/hooks";
import { dateAtNoon } from "@/features/gym/local-date";
import { groupSets } from "@/features/gym/set-groups";
import { useGymLabels } from "./use-gym-labels";

/** The exercise's last sessions, newest first, each as its runs of identical sets. */
export function ExerciseHistory({ exerciseId }: { exerciseId: string }) {
  const t = useTranslations("gym.exercise");
  const format = useFormatter();
  const labels = useGymLabels();
  const history = useExerciseHistory(exerciseId);
  const sessions = history.data?.sessions ?? [];
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">{t("lastSessions")}</h3>
      {history.isError ? <p className="text-destructive text-sm">{t("historyFailed")}</p> : null}
      {history.isSuccess && sessions.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("noHistory")}</p>
      ) : null}
      {sessions.length === 0 ? null : (
        <ul className="flex flex-col gap-1 rounded-xl bg-muted px-3 py-2">
          {sessions.map((session) => {
            const sets = session.entries.flatMap((entry) => entry.sets);
            return (
              <li className="flex justify-between gap-3 text-sm" key={session.date}>
                <span className="text-muted-foreground">
                  {format.dateTime(dateAtNoon(session.date), {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                </span>
                <span className="text-end font-semibold">
                  {groupSets(sets).map(labels.group).join(", ")}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
