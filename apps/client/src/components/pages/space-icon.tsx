import { cn } from "@anbase/ui";
import { FileText } from "lucide-react";
import {
  GLYPH_TILE_SIZE_CLASSES,
  GlyphTile,
  type GlyphTileSize,
} from "@/components/apps/glyph-tile";
import { appTone } from "@/features/apps/appearance";
import type { Space } from "@/features/pages/api";

export interface SpaceIconProps {
  readonly space: Pick<Space, "icon" | "accent">;
  readonly size: GlyphTileSize;
}

/** A space's own icon (an emoji or short text) on its accent tone, or a page glyph. */
export function SpaceIcon({ space, size }: SpaceIconProps) {
  const tone = appTone(space.accent);
  if (space.icon === null) return <GlyphTile icon={FileText} size={size} tone={tone} />;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center text-[1.5em] leading-none",
        tone,
        GLYPH_TILE_SIZE_CLASSES[size],
      )}
    >
      {space.icon}
    </span>
  );
}
