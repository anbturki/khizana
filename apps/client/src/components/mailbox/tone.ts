// Mailbox draws with the host's indigo tone (its manifest accent), never a colour of its own.
// Tailwind only generates classes it sees written out, so each one is spelled in full.
export const MAILBOX_TONE = {
  strong: "bg-ink-indigo text-card hover:bg-ink-indigo/90",
  soft: "bg-tint-indigo text-ink-indigo",
} as const;

export const MAILBOX_SURFACE = {
  row: "rounded-lg bg-card",
} as const;
