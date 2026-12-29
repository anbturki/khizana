/**
 * Spread on a screen's root to drop the shell's reading width and use the whole area. The shell
 * matches it with `has-[[data-full-width]]`, which names the attribute literally for Tailwind.
 */
export const FULL_WIDTH = { "data-full-width": true } as const;
