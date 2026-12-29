import type { HostPermission } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { GlyphTile } from "@/components/apps/glyph-tile";
import { PERMISSION_ICONS, PERMISSION_KEYS } from "@/components/apps/permission-labels";

export interface PermissionSummaryProps {
  readonly title: string;
  readonly permissions: readonly HostPermission[];
  readonly tone: string;
  readonly appName: string;
  readonly workspaceName: string;
}

export function PermissionSummary({
  title,
  permissions,
  tone,
  appName,
  workspaceName,
}: PermissionSummaryProps) {
  const t = useTranslations("apps.permissionInfo");
  const headingId = useId();
  if (!permissions.length) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h3 className="font-bold text-[13px] text-muted-foreground" id={headingId}>
        {title}
      </h3>
      <ul className="flex flex-col gap-2.5 text-sm">
        {permissions.map((permission) => (
          <li className="flex items-center gap-3" key={permission}>
            <GlyphTile
              className="size-9 p-[9px]"
              icon={PERMISSION_ICONS[permission]}
              size="rail"
              tone={tone}
            />
            {t(`${PERMISSION_KEYS[permission]}.detail`, { app: appName, workspace: workspaceName })}
          </li>
        ))}
      </ul>
    </section>
  );
}
