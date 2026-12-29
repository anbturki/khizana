import { AI_JUDGE_LIMITS, RUBRIC_ID_PATTERN } from "@khizana/shared/host";
import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";
import { declaresAny, PORT_PERMISSIONS } from "./port-permissions";

export function checkRubrics(app: MiniApp, issues: IssueList): void {
  const { id, rubrics = [] } = app.manifest;
  const at = `${id}.rubrics`;
  if (rubrics.length > AI_JUDGE_LIMITS.rubricsPerAppMax) {
    issues.add(at, `An app declares at most ${AI_JUDGE_LIMITS.rubricsPerAppMax} rubrics.`);
  }
  if (rubrics.length && !declaresAny(app, [PORT_PERMISSIONS.aiJudge])) {
    issues.add(at, "Declaring rubrics needs permission ai.judge.");
  }
  for (const rubric of rubrics) {
    if (!RUBRIC_ID_PATTERN.test(rubric.id)) {
      issues.add(at, "A rubric id is lowercase words joined by underscores.");
    }
    const instructions = rubric.instructions.trim();
    if (instructions === "" || instructions.length > AI_JUDGE_LIMITS.instructionsMaxChars) {
      issues.add(
        at,
        `Rubric instructions are 1 to ${AI_JUDGE_LIMITS.instructionsMaxChars} characters.`,
      );
    }
    if (!rubric.criteria.length || rubric.criteria.length > AI_JUDGE_LIMITS.criteriaMax) {
      issues.add(at, `A rubric has 1 to ${AI_JUDGE_LIMITS.criteriaMax} criteria.`);
    }
    for (const criterion of rubric.criteria) {
      if (!RUBRIC_ID_PATTERN.test(criterion.id) || criterion.description.trim() === "") {
        issues.add(at, "A criterion has a lowercase underscore id and a description.");
      }
    }
    for (const duplicate of findDuplicates(rubric.criteria.map((criterion) => criterion.id))) {
      issues.add(at, `Criterion ${duplicate} is declared twice in rubric ${rubric.id}.`);
    }
  }
  for (const duplicate of findDuplicates(rubrics.map((rubric) => rubric.id))) {
    issues.add(at, `Rubric id ${duplicate} is declared more than once.`);
  }
}
