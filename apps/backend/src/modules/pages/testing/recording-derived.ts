import type { DerivedSource, PageDerivedData } from "../application/page-derived";

export interface RecordingDerived extends PageDerivedData {
  readonly saves: readonly DerivedSource[];
  readonly archives: readonly (readonly string[])[];
  readonly restores: readonly (readonly string[])[];
}

/** Keeps every call the use cases make, so tests can check what was derived and when. */
export function createRecordingDerived(): RecordingDerived {
  const saves: DerivedSource[] = [];
  const archives: string[][] = [];
  const restores: string[][] = [];
  return {
    saves,
    archives,
    restores,
    async saved(_ctx, source) {
      saves.push(source);
    },
    async archived(_ctx, pageIds) {
      archives.push([...pageIds]);
    },
    async restored(_ctx, sources) {
      restores.push(sources.map((source) => source.id));
    },
  };
}
