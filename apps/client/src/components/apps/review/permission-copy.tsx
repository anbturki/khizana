import type { HostPermission } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { GlyphTile } from "../glyph-tile";
import { PERMISSION_ICONS, PERMISSION_KEYS } from "../permission-labels";

export interface PermissionCopyProps {
  readonly permission: HostPermission;
  readonly appName: string;
  readonly workspaceName: string;
}

/** A permission's icon, short name and what it lets the app do. The icon is for wide screens. */
export function PermissionCopy({ permission, appName, workspaceName }: PermissionCopyProps) {
  const t = useTranslations("apps.permissionInfo");
  const key = PERMISSION_KEYS[permission];
  return (
    <>
      <GlyphTile
        className="hidden md:flex"
        icon={PERMISSION_ICONS[permission]}
        size="header"
        tone="bg-app-tint text-app-ink"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold text-[15px]">{t(`${key}.title`)}</span>
        <span className="text-[13px] text-muted-foreground">
          {t(`${key}.detail`, { app: appName, workspace: workspaceName })}
        </span>
      </span>
    </>
  );
}
