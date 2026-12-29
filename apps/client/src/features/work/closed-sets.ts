import type { Priority, StatusCategory, TaskGroupBy } from "@khizana/shared/work";

// Named members of the shared Work sets, checked against them so they cannot drift.
export const PRIORITY = {
  none: "none",
  low: "low",
  medium: "medium",
  high: "high",
  urgent: "urgent",
} as const satisfies { [K in Priority]: K };

export const TASK_GROUP_BY = {
  status: "status",
  category: "category",
  priority: "priority",
  assignee: "assignee",
  label: "label",
  milestone: "milestone",
  project: "project",
} as const satisfies { [K in TaskGroupBy]: K };

/** The status dot of each category, drawn from the host's palette. */
export const CATEGORY_DOT: Record<StatusCategory, string> = {
  backlog: "bg-muted-foreground/40",
  todo: "bg-muted-foreground",
  active: "bg-ink-indigo",
  done: "bg-ink-teal",
  canceled: "bg-muted-foreground/20",
};

export const PRIORITY_TONE: Record<Priority, string> = {
  none: "text-muted-foreground/60",
  low: "text-muted-foreground",
  medium: "text-ink-amber",
  high: "text-ink-rose",
  urgent: "text-destructive",
};
