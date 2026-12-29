import type { MuscleGroup } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { ChipGroup, ToggleChip } from "./chips";

export interface MuscleFilterProps {
  readonly groups: readonly MuscleGroup[];
  readonly selected: string | null;
  readonly onGroup: (id: string | null) => void;
  /** Given in the library, where archived exercises can be shown; pickers leave it out. */
  readonly archived?: { readonly shown: boolean; readonly onToggle: () => void };
}

/** Filter chips made of the member's own muscle groups, plus a switch for archived exercises. */
export function MuscleFilter({ groups, selected, onGroup, archived }: MuscleFilterProps) {
  const t = useTranslations("gym.library");
  return (
    <ChipGroup label={t("filterLabel")}>
      <ToggleChip onClick={() => onGroup(null)} pressed={selected === null}>
        {t("all")}
      </ToggleChip>
      {groups.map((group) => (
        <ToggleChip
          key={group.id}
          onClick={() => onGroup(group.id)}
          pressed={selected === group.id}
        >
          {group.name}
        </ToggleChip>
      ))}
      {archived === undefined ? null : (
        <ToggleChip onClick={archived.onToggle} pressed={archived.shown}>
          {t("archived")}
        </ToggleChip>
      )}
    </ChipGroup>
  );
}
