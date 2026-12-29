import { cn } from "@anbase/ui";
import type { LucideIcon } from "lucide-react";

export const GLYPH_TILE_SIZES = ["launcher", "detail", "row", "rail", "header"] as const;
export type GlyphTileSize = (typeof GLYPH_TILE_SIZES)[number];

export const GLYPH_TILE_SIZE_CLASSES = {
  launcher: "size-16 rounded-2xl p-[18px] md:size-[92px] md:rounded-4xl md:p-[26px]",
  detail: "size-16 rounded-2xl p-[17px]",
  row: "size-[52px] rounded-xl p-3.5",
  rail: "size-11 rounded-xl p-2.5",
  header: "size-10 rounded-xl p-[9px]",
} as const satisfies Record<GlyphTileSize, string>;

export interface GlyphTileProps {
  readonly icon: LucideIcon;
  readonly tone: string;
  readonly size: GlyphTileSize;
  readonly className?: string;
}

export function GlyphTile({ icon: Icon, tone, size, className }: GlyphTileProps) {
  return (
    <span
      aria-hidden
      className={cn("flex shrink-0", tone, GLYPH_TILE_SIZE_CLASSES[size], className)}
    >
      <Icon className="size-full" />
    </span>
  );
}
