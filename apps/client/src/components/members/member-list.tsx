"use client";

import { ConfirmDialog } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { WorkspaceMember } from "@/features/workspaces/api";
import { useChangeMemberRole, useRemoveMember } from "@/features/workspaces/hooks";
import { assignableRoles, canChangeMember } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { MemberRow } from "./member-row";

function memberName(member: WorkspaceMember): string {
  return member.name === "" ? member.email : member.name;
}

export function MemberList({ members }: { members: readonly WorkspaceMember[] }) {
  const t = useTranslations("members");
  const common = useTranslations("common");
  const { workspace, user } = useWorkspace();
  const changeRole = useChangeMemberRole(workspace.id);
  const remove = useRemoveMember(workspace.id);
  const [removing, setRemoving] = useState<WorkspaceMember | null>(null);
  const pending = changeRole.isPending || remove.isPending;

  const confirmRemove = () => {
    if (removing === null) return;
    remove.mutate(removing.id, { onSuccess: () => setRemoving(null) });
  };

  return (
    <>
      <ul className="divide-y divide-divider">
        {members.map((member) => {
          const isSelf = member.userId === user.id;
          const editable = !isSelf && canChangeMember(workspace.role, member.role);
          return (
            <MemberRow
              choices={editable ? assignableRoles(workspace.role) : []}
              isSelf={isSelf}
              key={member.id}
              member={member}
              onRemove={() => setRemoving(member)}
              onRoleChange={(next) => changeRole.mutate({ memberId: member.id, role: next })}
              pending={pending}
            />
          );
        })}
      </ul>
      {changeRole.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {changeRole.error.message}
        </p>
      )}
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("remove")}
        description={t("removeDescription")}
        error={remove.error?.message ?? null}
        onConfirm={confirmRemove}
        onOpenChange={(open) => setRemoving(open ? removing : null)}
        open={removing !== null}
        pending={remove.isPending}
        pendingLabel={t("removing")}
        title={t("removeTitle", { name: removing === null ? "" : memberName(removing) })}
        variant="destructive"
      />
    </>
  );
}
