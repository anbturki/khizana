"use client";

import { Badge } from "@anbase/components";
import type { HostPermission } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { CheckboxGroup, type CheckboxOption } from "@/components/forms/checkbox-group";
import { PERMISSION_KEYS } from "./permission-labels";

export interface PermissionChoicesProps {
  readonly permissions: {
    readonly required: readonly HostPermission[];
    readonly optional: readonly HostPermission[];
  };
  readonly value: readonly HostPermission[];
  readonly onChange: (value: HostPermission[]) => void;
}

/** Required permissions shown granted; optional ones the owner picks. */
export function PermissionChoices({ permissions, value, onChange }: PermissionChoicesProps) {
  const t = useTranslations("apps");
  const requiredBadge = (
    <Badge className="ms-2" size="compact" variant="outline">
      {t("requiredPermission")}
    </Badge>
  );
  const options: CheckboxOption<HostPermission>[] = [
    ...permissions.required.map((permission) => ({
      value: permission,
      label: t(`permission.${PERMISSION_KEYS[permission]}`),
      locked: true,
      hint: requiredBadge,
    })),
    ...permissions.optional.map((permission) => ({
      value: permission,
      label: t(`permission.${PERMISSION_KEYS[permission]}`),
    })),
  ];

  if (!options.length) {
    return <p className="text-muted-foreground text-sm">{t("noPermissions")}</p>;
  }
  return (
    <CheckboxGroup legend={t("permissions")} onChange={onChange} options={options} value={value} />
  );
}
