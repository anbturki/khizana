import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { GlyphTile } from "@/components/apps/glyph-tile";
import type { Installation } from "@/features/apps/api";
import { useAppOpener } from "@/features/apps/app-opener";
import { LAUNCHER_STATES, type LauncherApp } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { appEntryPath } from "@/lib/routes";
import { useOverlay } from "@/lib/use-overlay";
import { AppLauncherTile } from "./app-launcher-tile";
import { LauncherTile } from "./launcher-tile";

export interface AppLauncherGridProps {
  readonly apps: readonly LauncherApp[];
  readonly installations: readonly Installation[];
  readonly canManage: boolean;
}

export function AppLauncherGrid({ apps, installations, canManage }: AppLauncherGridProps) {
  const t = useTranslations("home");
  const { workspace } = useWorkspace();
  const open = useAppOpener();
  const addApps = useOverlay(OVERLAY_PARAMS.addApps);
  const moreLabel = canManage ? t("addApp") : t("allApps");

  function tileHref(app: LauncherApp): string {
    const entry = appEntryPath(workspace.slug, app.app);
    if (app.state === LAUNCHER_STATES.needsAccess) return entry;
    return open(workspace.slug, app.app) ?? entry;
  }
  return (
    <ul className="grid grid-cols-4 gap-x-2 gap-y-5 md:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] md:gap-x-3 md:gap-y-8">
      {apps.map((app) => {
        const installation = installations.find((one) => one.app === app.app);
        if (installation === undefined) return null;
        return (
          <AppLauncherTile
            action={{ href: tileHref(app) }}
            app={app}
            installation={installation}
            key={app.app}
          />
        );
      })}
      <LauncherTile
        className="text-muted-foreground"
        glyph={<GlyphTile className="p-5 md:p-7" icon={Plus} size="launcher" tone="bg-muted" />}
        action={{ onClick: () => addApps.open() }}
        label={moreLabel}
      />
    </ul>
  );
}
