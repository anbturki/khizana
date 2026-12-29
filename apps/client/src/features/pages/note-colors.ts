import type { NoteColor } from "@khizana/shared/host";

/** How each note colour draws: a light paper and an ink that reads on it. */
export const NOTE_SWATCHES = {
  yellow: { paper: "#f7ecd2", ink: "#6b4400" },
  pink: { paper: "#f8dde3", ink: "#7a2140" },
  blue: { paper: "#dce9f7", ink: "#1d4a7a" },
  green: { paper: "#dcefe0", ink: "#1f5c33" },
  violet: { paper: "#e8e0f5", ink: "#4b2a7a" },
} as const satisfies Record<NoteColor, { paper: string; ink: string }>;
