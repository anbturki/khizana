"use client";

import {
  ContextMenuItem,
  ContextMenuSeparator,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@anbase/components";
import { useOpenAppActions } from "@/features/apps/use-open-app-actions";

const ITEM_CLASS = "rounded-2xl px-3.5 py-2.5";

/** The ways to open an app, first in a tile's right-click menu. */
export function OpenAppContextItems({ app }: { app: string }) {
  const actions = useOpenAppActions(app);
  return (
    <>
      {actions.map((action) => (
        <ContextMenuItem className={ITEM_CLASS} key={action.id} onSelect={action.run}>
          {action.label}
        </ContextMenuItem>
      ))}
      <ContextMenuSeparator />
    </>
  );
}

/** The same ways to open an app, first in the options button's menu. */
export function OpenAppDropdownItems({ app }: { app: string }) {
  const actions = useOpenAppActions(app);
  return (
    <>
      {actions.map((action) => (
        <DropdownMenuItem className={ITEM_CLASS} key={action.id} onSelect={action.run}>
          {action.label}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
    </>
  );
}
