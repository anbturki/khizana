// Work draws with the host's indigo tone (its manifest accent), never a colour of its own.
// Tailwind only generates classes it sees written out, so each one is spelled in full.
export const WORK_TONE = {
  strong: "bg-ink-indigo text-card hover:bg-ink-indigo/90",
  soft: "bg-tint-indigo text-ink-indigo",
  quiet: "bg-muted text-foreground hover:bg-muted/70",
} as const;

/** One dense row or card: a tone, never an outline. */
export const WORK_SURFACE = {
  row: "rounded-lg bg-card",
  column: "rounded-xl bg-muted/60",
} as const;
