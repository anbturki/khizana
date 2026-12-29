"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { ArrowUpRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { ExerciseDetail } from "@/features/gym/api";
import { useAddResource, useRemoveResource } from "@/features/gym/hooks";
import { ResourceForm } from "./resource-form";

/** Links on how to do the exercise: open, remove, or add one. */
export function ExerciseResources({ exercise }: { exercise: ExerciseDetail }) {
  const t = useTranslations("gym.exercise");
  const add = useAddResource();
  const remove = useRemoveResource();
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">{t("resources")}</h3>
      {exercise.resources.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("noResources")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {exercise.resources.map((resource) => (
            <li
              className="flex items-center gap-1 rounded-2xl bg-background pe-1"
              key={resource.id}
            >
              <a
                className={cn(
                  "flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2",
                  FOCUS_RING,
                )}
                href={resource.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-semibold text-[15px]">{resource.title}</span>
                  <span className="truncate text-muted-foreground text-xs">
                    {new URL(resource.url).host}
                  </span>
                </span>
                <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </a>
              <Button
                aria-label={t("removeResource", { title: resource.title })}
                disabled={remove.isPending}
                onClick={() => remove.mutate({ exerciseId: exercise.id, resourceId: resource.id })}
                size="icon-lg"
                type="button"
                variant="ghost"
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ResourceForm
        failed={add.isError}
        onAdd={(link) => add.mutateAsync({ exerciseId: exercise.id, ...link })}
        pending={add.isPending}
      />
    </section>
  );
}
