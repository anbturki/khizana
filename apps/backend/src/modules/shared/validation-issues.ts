import type { ValidationIssue } from "@anbase/errors";
import type { z } from "zod";

export function toValidationIssues(error: z.ZodError): readonly ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
}
