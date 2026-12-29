import type { HostPermission } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { PermissionCopy } from "./permission-copy";
import { ReviewSection } from "./review-section";

export interface OptionalPermissionsProps {
  readonly permissions: readonly HostPermission[];
  readonly ticked: readonly HostPermission[];
  readonly onToggle: (permission: HostPermission) => void;
  readonly readOnly: boolean;
  readonly appName: string;
  readonly workspaceName: string;
}

export function OptionalPermissions({
  permissions,
  ticked,
  onToggle,
  readOnly,
  appName,
  workspaceName,
}: OptionalPermissionsProps) {
  const t = useTranslations("review");
  const headingId = useId();
  if (!permissions.length) return null;
  const title = readOnly ? t("optional") : t("optionalEditable");
  return (
    <ReviewSection headingId={headingId} title={title}>
      <ul aria-labelledby={headingId} className="flex flex-col gap-3">
        {permissions.map((permission) => (
          <li key={permission}>
            <label className="flex min-h-9 cursor-pointer items-start gap-3 has-[:disabled]:cursor-default">
              <PermissionCopy
                appName={appName}
                permission={permission}
                workspaceName={workspaceName}
              />
              <input
                checked={ticked.includes(permission)}
                className="mt-0.5 size-[22px] shrink-0 accent-primary"
                disabled={readOnly}
                onChange={() => onToggle(permission)}
                type="checkbox"
              />
            </label>
          </li>
        ))}
      </ul>
    </ReviewSection>
  );
}
