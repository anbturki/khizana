"use client";

import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import {
  useMachines,
  useMuscleGroups,
  useSaveMachine,
  useSaveMuscleGroup,
} from "@/features/gym/hooks";
import { LIBRARY_KIND } from "@/features/gym/params";
import { NameCreateForm } from "./name-create-form";
import { GYM_SURFACE } from "./tone";

type NamedKind = typeof LIBRARY_KIND.machines | typeof LIBRARY_KIND.muscleGroups;

interface NamedRow {
  readonly id: string;
  readonly name: string;
  readonly note: string;
}

function useNamedRows(kind: NamedKind) {
  const machines = useMachines();
  const groups = useMuscleGroups();
  const saveMachine = useSaveMachine();
  const saveGroup = useSaveMuscleGroup();
  if (kind === LIBRARY_KIND.machines) {
    const rows = machines.data?.machines.map((m) => ({ id: m.id, name: m.name, note: m.notes }));
    return {
      query: machines,
      rows,
      create: (name: string) => saveMachine.mutateAsync({ name }),
      saving: saveMachine,
    };
  }
  const rows = groups.data?.muscleGroups.map((g) => ({ id: g.id, name: g.name, note: "" }));
  return {
    query: groups,
    rows,
    create: (name: string) => saveGroup.mutateAsync(name),
    saving: saveGroup,
  };
}

/** Machines or muscle groups: a list of names the member creates, with a field to add one. */
export function LibraryNames({ kind }: { kind: NamedKind }) {
  const t = useTranslations(`gym.library.${kind}`);
  const { query, rows, create, saving } = useNamedRows(kind);
  if (query.isPending) return <LoadingRegion label={t("loading")} />;
  if (query.isError) return <ErrorRegion error={query.error} onRetry={() => query.refetch()} />;
  const list: readonly NamedRow[] = rows ?? [];
  return (
    <>
      <NameCreateForm
        failed={saving.isError}
        label={t("create")}
        onCreate={create}
        pending={saving.isPending}
        placeholder={t("placeholder")}
      />
      {list.length === 0 ? (
        <EmptyRegion description={t("emptyText")} title={t("emptyTitle")} />
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((row) => (
            <li className={`${GYM_SURFACE.row} flex flex-col gap-0.5 px-3 py-2`} key={row.id}>
              <span className="font-semibold">{row.name}</span>
              {row.note === "" ? null : (
                <span className="text-muted-foreground text-sm">{row.note}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
