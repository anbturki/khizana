import { cn } from "@anbase/ui";
import type { PageKind } from "@khizana/shared/host";
import { FileText, LayoutDashboard, type LucideIcon } from "lucide-react";

interface PageKindLook {
  readonly icon: LucideIcon;
  readonly tone: string;
}

/** How each page kind is marked wherever a page is listed: one icon and one tint per kind. */
export const PAGE_KIND_LOOKS = {
  doc: { icon: FileText, tone: "bg-tint-teal text-ink-teal" },
  canvas: { icon: LayoutDashboard, tone: "bg-tint-indigo text-ink-indigo" },
} as const satisfies Record<PageKind, PageKindLook>;

export const KIND_TILE_SIZES = ["sm", "lg"] as const;
export type KindTileSize = (typeof KIND_TILE_SIZES)[number];

const TILE_SIZE_CLASS = {
  sm: "size-5 rounded-md [&_svg]:size-3",
  lg: "size-10 rounded-xl [&_svg]:size-5",
} as const satisfies Record<KindTileSize, string>;

export interface PageKindTileProps {
  readonly kind: PageKind;
  readonly size?: KindTileSize;
}

/** The kind's icon on its tint; decorative, so the page's name carries the meaning. */
export function PageKindTile({ kind, size = "sm" }: PageKindTileProps) {
  const { icon: Icon, tone } = PAGE_KIND_LOOKS[kind];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        tone,
        TILE_SIZE_CLASS[size],
      )}
    >
      <Icon />
    </span>
  );
}
