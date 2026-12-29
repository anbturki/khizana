"use client";

import type { Board } from "@khizana/shared/host";
import { useStore } from "@xyflow/react";
import { useTranslations } from "next-intl";
import type { SelectedElement } from "@/features/pages/canvas-bridge";

const TAG_PX = 11;
const TAG_GAP_PX = 4;

/** The selected element's box over its board, drawn on the stage in the board's own pixels. */
export function ElementOutline({ board, element }: { board: Board; element: SelectedElement }) {
  const t = useTranslations("pages.canvas");
  const zoom = useStore((state) => state.transform[2]);
  const tag = element.crumbs.at(-1) ?? "";
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-[1000] outline-2 outline-primary"
      style={{
        transform: `translate(${board.x + element.rect.x}px, ${board.y + element.rect.y}px)`,
        width: element.rect.w,
        height: element.rect.h,
        outlineWidth: 2 / zoom,
      }}
    >
      <span
        className="absolute bottom-full left-0 whitespace-nowrap rounded-md rounded-bl-none bg-primary px-2 py-0.5 text-primary-foreground"
        style={{ fontSize: TAG_PX / zoom, marginBottom: TAG_GAP_PX / zoom }}
      >
        {t("elementTag", {
          tag,
          w: Math.round(element.rect.w),
          h: Math.round(element.rect.h),
        })}
      </span>
    </div>
  );
}
