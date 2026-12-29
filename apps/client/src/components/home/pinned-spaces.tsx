"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { SpaceIcon } from "@/components/pages/space-icon";
import { usePins } from "@/features/pages/hooks";
import { spaceHref } from "@/features/pages/space-href";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { LauncherTile } from "./launcher-tile";

/** The member's pinned spaces as launcher tiles; nothing at all until they pin one. */
export function PinnedSpaces() {
  const t = useTranslations("home");
  const headingId = useId();
  const { workspace } = useWorkspace();
  const pins = usePins(workspace.id);
  const spaces = pins.data?.data ?? [];
  if (spaces.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 md:gap-5">
      <h2 className="font-bold text-base md:text-lg" id={headingId}>
        {t("yourSpaces")}
      </h2>
      <ul className="grid grid-cols-4 gap-x-2 gap-y-5 md:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] md:gap-x-3 md:gap-y-8">
        {spaces.map((space) => (
          <LauncherTile
            action={{ href: spaceHref(workspace.slug, space) }}
            glyph={<SpaceIcon size="launcher" space={space} />}
            key={space.id}
            label={space.name}
          />
        ))}
      </ul>
    </section>
  );
}
