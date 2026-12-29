import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@anbase/components";
import { cn } from "@anbase/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";

export type LauncherTileAction = { readonly href: string } | { readonly onClick: () => void };

export interface LauncherTileProps {
  readonly action: LauncherTileAction;
  readonly glyph: ReactNode;
  readonly label: string;
  readonly note?: string;
  /** A control kept in the tile's corner, shown on hover and focus (always on touch screens). */
  readonly corner?: ReactNode;
  /** Items for the right-click menu; without them the tile has none. */
  readonly menu?: ReactNode;
  readonly className?: string;
}

/** One square on the home screen: a glyph, its name and an optional status line under it. */
export function LauncherTile({
  action,
  glyph,
  label,
  note,
  corner,
  menu,
  className,
}: LauncherTileProps) {
  const tileClass = cn(
    "flex min-w-0 flex-1 flex-col items-center gap-2 rounded-2xl pb-1 text-center md:gap-2.5",
    FOCUS_RING,
    className,
  );
  const content = (
    <>
      {glyph}
      <span className="flex min-w-0 max-w-full flex-col">
        <span className="truncate font-semibold text-xs md:text-sm">{label}</span>
        {note === undefined ? null : (
          <span className="font-bold text-[11px] text-warning md:text-xs">{note}</span>
        )}
      </span>
    </>
  );
  const tile = (
    <li className="group relative flex min-w-0">
      {"href" in action ? (
        <Link className={tileClass} href={action.href}>
          {content}
        </Link>
      ) : (
        <button className={tileClass} onClick={action.onClick} type="button">
          {content}
        </button>
      )}
      {corner === undefined ? null : (
        <div className="absolute end-0 top-0 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          {corner}
        </div>
      )}
    </li>
  );
  if (menu === undefined) return tile;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{tile}</ContextMenuTrigger>
      <ContextMenuContent className="flex w-80 flex-col gap-0.5 rounded-[1.25rem] bg-card p-2 shadow-(--shadow-menu)">
        {menu}
      </ContextMenuContent>
    </ContextMenu>
  );
}
