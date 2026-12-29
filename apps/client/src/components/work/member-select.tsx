"use client";

import { useTranslations } from "next-intl";
import { useWorkspaceMembers } from "@/features/workspaces/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { ChoiceSelect } from "./choice-select";

export interface MemberSelectProps {
  readonly value: string | null;
  readonly onChange: (userId: string | null) => void;
}

/** The workspace's members by name, the signed-in one first. */
export function MemberSelect({ value, onChange }: MemberSelectProps) {
  const t = useTranslations("work.fields");
  const { workspace, user } = useWorkspace();
  const members = useWorkspaceMembers(workspace.id).data?.data ?? [];
  const others = members
    .filter((member) => member.userId !== user.id)
    .map((member) => ({ value: member.userId, label: member.name }));
  return (
    <ChoiceSelect
      choices={[{ value: user.id, label: t("you") }, ...others]}
      label={t("assignee")}
      noneLabel={t("unassigned")}
      onChange={onChange}
      value={value}
    />
  );
}
