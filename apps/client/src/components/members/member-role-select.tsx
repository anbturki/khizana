"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@anbase/components";
import type { WorkspaceRole } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { isWorkspaceRole } from "@/features/workspaces/model";

export interface MemberRoleSelectProps {
  readonly name: string;
  readonly role: WorkspaceRole;
  readonly choices: readonly WorkspaceRole[];
  readonly disabled: boolean;
  readonly onChange: (role: WorkspaceRole) => void;
}

export function MemberRoleSelect({
  name,
  role,
  choices,
  disabled,
  onChange,
}: MemberRoleSelectProps) {
  const t = useTranslations("members");
  const handleChange = (value: string) => {
    if (isWorkspaceRole(value)) onChange(value);
  };
  return (
    <Select disabled={disabled} onValueChange={handleChange} value={role}>
      <SelectTrigger aria-label={t("roleFor", { name })} className="w-32" size="sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {choices.map((choice) => (
          <SelectItem key={choice} value={choice}>
            {t(`role.${choice}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
