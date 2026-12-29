// Gym draws with the host's amber tone (its manifest accent), never a colour of its own.
// Tailwind only generates classes it sees written out, so each one is spelled in full.
export const GYM_TONE = {
  /** The main action on a screen. */
  strong: "bg-ink-amber text-card hover:bg-ink-amber/90",
  /** The current tab, a pressed segment or chip, today in the week. */
  soft: "bg-tint-amber text-ink-amber",
  /** A pressed filter chip in a list of plain chips. */
  quiet: "bg-muted text-foreground",
} as const;

export const GYM_SURFACE = {
  row: "rounded-2xl bg-card",
  done: "rounded-2xl bg-muted",
} as const;
