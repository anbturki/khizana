import type { MiniAppCatalog } from "../../mini-apps/core/catalog-port";
import type { JudgeRubric, RubricCatalog } from "../application/ai-judge";

export function createManifestRubricCatalog(apps: MiniAppCatalog): RubricCatalog {
  return {
    find(app, rubricId): JudgeRubric | null {
      const rubrics = apps.get(app)?.manifest.rubrics ?? [];
      return rubrics.find((rubric) => rubric.id === rubricId) ?? null;
    },
  };
}
