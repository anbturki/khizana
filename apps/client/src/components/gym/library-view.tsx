"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import {
  GYM_PARAMS,
  LIBRARY_KIND,
  LIBRARY_KINDS,
  type LibraryKind,
  NEW_EXERCISE,
  readLibraryKind,
} from "@/features/gym/params";
import { useOverlay } from "@/lib/use-overlay";
import { LibraryExercises } from "./library-exercises";
import { LibraryNames } from "./library-names";
import { Screen, ScreenHead } from "./screen";
import { Segmented } from "./segmented";
import { GYM_TONE } from "./tone";

function KindBody({ kind }: { kind: LibraryKind }) {
  switch (kind) {
    case LIBRARY_KIND.machines:
      return <LibraryNames kind={kind} />;
    case LIBRARY_KIND.muscleGroups:
      return <LibraryNames kind={kind} />;
    case LIBRARY_KIND.exercises:
      return <LibraryExercises />;
  }
}

export function LibraryView() {
  const t = useTranslations("gym.library");
  const kindParam = useOverlay(GYM_PARAMS.kind);
  const form = useOverlay(GYM_PARAMS.exerciseForm);
  const kind = readLibraryKind(kindParam.params);
  return (
    <Screen className="gap-4">
      <ScreenHead
        actions={
          <Button
            className={cn("rounded-xl", GYM_TONE.strong)}
            onClick={() => form.open(NEW_EXERCISE)}
            size="lg"
            type="button"
          >
            {t("newExercise")}
          </Button>
        }
        title={t("title")}
      />
      <Segmented
        label={t("kindLabel")}
        onChange={(next) => kindParam.replace(next)}
        options={LIBRARY_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))}
        value={kind}
      />
      <KindBody kind={kind} />
    </Screen>
  );
}
