"use client";

import { Alert, AlertDescription, Button, FormDialog } from "@anbase/components";
import { FormInputField, FormProvider, FormSelectField, useZodForm } from "@anbase/forms";
import { WORKSPACE_ROLES, type WorkspaceRole } from "@khizana/shared/host";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import { z } from "zod";
import { useInviteMember } from "@/features/workspaces/hooks";
import { assignableRoles } from "@/features/workspaces/model";
import { useWorkspace } from "@/features/workspaces/workspace-context";

// Anyone who may invite is at least an editor, so this is always assignable.
const DEFAULT_ROLE: WorkspaceRole = "editor";

export function InviteMemberDialog() {
  const t = useTranslations("members");
  const common = useTranslations("common");
  const formId = useId();
  const { workspace } = useWorkspace();
  const invite = useInviteMember(workspace.id);
  const [open, setOpen] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const roles = assignableRoles(workspace.role);
  const schema = useMemo(
    () => z.object({ email: z.email(t("invalidEmail")), role: z.enum(WORKSPACE_ROLES) }),
    [t],
  );
  const form = useZodForm(schema, { defaultValues: { email: "", role: DEFAULT_ROLE } });
  const roleOptions = roles.map((role) => ({ value: role, label: t(`role.${role}`) }));

  const onSubmit = form.handleSubmit((input) =>
    invite.mutate(input, {
      onSuccess: () => {
        setSentTo(input.email);
        form.reset({ email: "", role: input.role });
      },
    }),
  );

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setSentTo(null);
  };

  return (
    <FormDialog
      cancelLabel={common("cancel")}
      description={t("inviteDescription")}
      formId={formId}
      onOpenChange={handleOpenChange}
      open={open}
      pending={invite.isPending}
      pendingLabel={t("sending")}
      submitLabel={t("sendInvite")}
      title={t("inviteTitle")}
      trigger={
        <Button size="sm" type="button">
          <UserPlus aria-hidden />
          {t("invite")}
        </Button>
      }
    >
      <FormProvider {...form}>
        <form className="grid gap-4" id={formId} onSubmit={onSubmit}>
          <FormInputField
            autoComplete="off"
            control={form.control}
            label={t("emailLabel")}
            name="email"
            type="email"
          />
          <FormSelectField
            control={form.control}
            label={t("roleLabel")}
            name="role"
            options={roleOptions}
          />
          <p aria-live="polite" className="text-muted-foreground text-sm">
            {sentTo === null ? "" : t("invited", { email: sentTo })}
          </p>
          {invite.error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{invite.error.message}</AlertDescription>
            </Alert>
          )}
        </form>
      </FormProvider>
    </FormDialog>
  );
}
