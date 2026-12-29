import type { ValidationIssue } from "@anbase/errors";

export class IssueList {
  readonly #issues: ValidationIssue[] = [];

  add(path: string, message: string): void {
    this.#issues.push({ path, message });
  }

  addAll(issues: readonly ValidationIssue[]): void {
    this.#issues.push(...issues);
  }

  toArray(): readonly ValidationIssue[] {
    return [...this.#issues];
  }
}

export function findDuplicates(values: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}
