import { useTranslations } from "next-intl";
import { useId } from "react";
import { REQUIRED_STATES, type RequiredRow } from "@/features/apps/permission-review";
import { PermissionCopy } from "./permission-copy";
import { ReviewSection } from "./review-section";

export interface RequiredPermissionsProps {
  readonly rows: readonly RequiredRow[];
  readonly appName: string;
  readonly workspaceName: string;
}

export function RequiredPermissions({ rows, appName, workspaceName }: RequiredPermissionsProps) {
  const t = useTranslations("review");
  const headingId = useId();
  if (!rows.length) return null;
  return (
    <ReviewSection headingId={headingId} title={t("required")}>
      <ul aria-labelledby={headingId} className="flex flex-col gap-3">
        {rows.map(({ permission, state }) => (
          <li className="flex items-start gap-3" key={permission}>
            <PermissionCopy
              appName={appName}
              permission={permission}
              workspaceName={workspaceName}
            />
            {state === REQUIRED_STATES.new ? (
              <span className="rounded-full bg-caution px-2.5 py-0.5 font-semibold text-caution-foreground text-xs">
                {t("new")}
              </span>
            ) : (
              <span className="font-semibold text-muted-foreground text-xs">{t("granted")}</span>
            )}
          </li>
        ))}
      </ul>
    </ReviewSection>
  );
}
