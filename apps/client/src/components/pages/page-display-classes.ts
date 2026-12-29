import { cn } from "@anbase/ui";
import type {
  ContentWidth,
  PageDisplay,
  TextSize,
  Typeface,
} from "@/features/pages/display/page-display";

const WIDTH_CLASS = {
  narrow: "max-w-[40rem]",
  wide: "max-w-[65rem]",
  full: "max-w-none",
} as const satisfies Record<ContentWidth, string>;

// The body's block sizes are in em (page-editor.css), so they scale with this.
const TEXT_SIZE_CLASS = {
  small: "text-sm",
  medium: "text-base",
  large: "text-lg",
} as const satisfies Record<TextSize, string>;

const TYPEFACE_CLASS = {
  sans: "font-sans",
  serif: "font-serif",
  mono: "font-mono",
} as const satisfies Record<Typeface, string>;

/** The document column's classes for the reader's width, text size and typeface. */
export function documentColumnClass(display: PageDisplay): string {
  return cn(
    "mx-auto flex w-full min-w-0 flex-1 flex-col gap-4",
    WIDTH_CLASS[display.width],
    TEXT_SIZE_CLASS[display.textSize],
    TYPEFACE_CLASS[display.typeface],
  );
}
