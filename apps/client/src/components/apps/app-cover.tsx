import { cn } from "@anbase/ui";
import type { MiniAppAccent } from "@khizana/shared/host";
import { appCover, appIcon } from "@/features/apps/appearance";

export const APP_COVER_SIZES = ["card", "compact", "preview", "detail"] as const;
export type AppCoverSize = (typeof APP_COVER_SIZES)[number];

// Covers are placeholder art until manifests carry an image: shape comes from the width.
const SIZE_CLASSES = {
  card: "aspect-[4/1] rounded-xl md:aspect-[12/5] md:rounded-2xl",
  compact: "aspect-[7/4] rounded-2xl",
  preview: "aspect-[2/1] rounded-2xl",
  detail: "aspect-[5/2] rounded-2xl md:aspect-[9/2]",
} as const satisfies Record<AppCoverSize, string>;

export interface AppCoverProps {
  readonly accent: MiniAppAccent;
  readonly icon: string;
  readonly size: AppCoverSize;
}

/** A gradient in the app's tone with two soft circles and its glyph, drawn at the end corner. */
export function AppCover({ accent, icon, size }: AppCoverProps) {
  const Icon = appIcon(icon);
  return (
    <div
      aria-hidden
      className={cn(
        "relative shrink-0 overflow-hidden bg-linear-135",
        appCover(accent),
        SIZE_CLASSES[size],
      )}
    >
      <span className="absolute -end-[8%] -top-[45%] aspect-square w-[62%] rounded-full bg-(--cover-glow)" />
      <span className="absolute start-[16%] -bottom-[38%] aspect-square w-[30%] rounded-full bg-(--cover-glow-soft)" />
      <Icon className="absolute end-[7%] bottom-[12%] h-[48%] w-auto opacity-90" />
    </div>
  );
}
