export const VIEWS = {
  today: "today",
  path: "path",
  playbook: "playbook",
  progress: "progress",
  daily: "daily",
  lesson: "lesson",
} as const;
export type PracticeViewId = (typeof VIEWS)[keyof typeof VIEWS];

export const VIEW_PARAM = "view";
export const CALL_PARAM = "call";
export const STEP_PARAM = "step";

export function viewHref(
  base: string,
  view: PracticeViewId,
  extra: Readonly<Record<string, string>> = {},
): string {
  if (view === VIEWS.today && Object.keys(extra).length === 0) return base;
  const params = new URLSearchParams({ [VIEW_PARAM]: view, ...extra });
  return `${base}?${params.toString()}`;
}
