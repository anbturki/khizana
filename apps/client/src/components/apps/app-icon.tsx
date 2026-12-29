import type { MiniAppAccent } from "@khizana/shared/host";
import { appIcon, appTone } from "@/features/apps/appearance";
import { GlyphTile, type GlyphTileSize } from "./glyph-tile";

export interface AppIconProps {
  readonly accent: MiniAppAccent;
  readonly icon: string;
  readonly size: GlyphTileSize;
  readonly className?: string;
}

export function AppIcon({ accent, icon, size, className }: AppIconProps) {
  return (
    <GlyphTile className={className} icon={appIcon(icon)} size={size} tone={appTone(accent)} />
  );
}
