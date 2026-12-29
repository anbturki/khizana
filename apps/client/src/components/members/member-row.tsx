"use client";

import { Avatar, AvatarFallback, Badge, Button, MetaText } from "@anbase/components";
import type { WorkspaceRole } from "@khizana/shared/host";
import { UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { WorkspaceMember } from "@/features/workspaces/api";
import { MemberRoleSelect } from "./member-role-select";

export interface MemberRowProps {
  readonly member: WorkspaceMember;
  readonly isSelf: boolean;
  /** Roles the viewer may set on this member; empty when they may not change it. */
  readonly choices: readonly WorkspaceRole[];
  readonly pending: boolean;
  readonly onRoleChange: (role: WorkspaceRole) => void;
  readonly onRemove: () => void;
}

export function MemberRow({
  member,
  isSelf,
  choices,
  pending,
  onRoleChange,
  onRemove,
}: MemberRowProps) {
  const t = useTranslations("members");
  const displayName = member.name === "" ? member.email : member.name;
  const editable = Boolean(choices.length);

  return (
    <li className="flex flex-wrap items-center gap-2.5 py-2.5">
      <Avatar size="md">
        <AvatarFallback className="bg-app-tint font-semibold text-app-ink">
          {displayName.slice(0, 1).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex items-center gap-2 truncate font-medium text-sm">
          {displayName}
          {isSelf ? <Badge size="compact">{t("you")}</Badge> : null}
        </span>
        <MetaText className="truncate">{member.email}</MetaText>
      </div>
      {editable ? (
        <>
          <MemberRoleSelect
            choices={choices}
            disabled={pending}
            name={displayName}
            onChange={onRoleChange}
            role={member.role}
          />
          <Button
            aria-label={t("removeFor", { name: displayName })}
            disabled={pending}
            onClick={onRemove}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <UserMinus aria-hidden />
          </Button>
        </>
      ) : (
        <Badge variant="outline">{t(`role.${member.role}`)}</Badge>
      )}
    </li>
  );
}
