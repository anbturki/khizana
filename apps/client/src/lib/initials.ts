const WORD_SEPARATOR = /\s+/;

/** Up to `max` leading letters of a name's words, uppercased; whole code points, so Arabic and emoji stay intact. */
export function initials(name: string, max: number): string {
  const letters = name
    .split(WORD_SEPARATOR)
    .filter((word) => word !== "")
    .map((word) => Array.from(word)[0] ?? "");
  return letters.slice(0, max).join("").toUpperCase();
}
