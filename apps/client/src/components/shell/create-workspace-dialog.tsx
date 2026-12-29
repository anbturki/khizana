"use client";

import { Alert, AlertDescription, FormDialog } from "@anbase/components";
import { FormInputField, FormProvider, useZodForm } from "@anbase/forms";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useId, useMemo } from "react";
import { z } from "zod";
import { WORKSPACE_NAME_MAX_CHARS } from "@/features/workspaces/api";
import { useCreateWorkspace } from "@/features/workspaces/hooks";
import { workspacePath } from "@/lib/routes";

export interface CreateWorkspaceDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function CreateWorkspaceDialog({ open, onOpenChange }: CreateWorkspaceDialogProps) {
  const t = useTranslations("createWorkspace");
  const common = useTranslations("common");
  const formId = useId();
  const router = useRouter();
  const create = useCreateWorkspace();
  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t("nameRequired"))
          .max(WORKSPACE_NAME_MAX_CHARS, t("nameTooLong", { max: WORKSPACE_NAME_MAX_CHARS })),
      }),
    [t],
  );
  const form = useZodForm(schema, { defaultValues: { name: "" } });

  const onSubmit = form.handleSubmit(({ name }) =>
    create.mutate(name, {
      onSuccess: (created) => {
        onOpenChange(false);
        form.reset();
        router.push(workspacePath(created.slug));
      },
    }),
  );

  return (
    <FormDialog
      cancelLabel={common("cancel")}
      description={t("description")}
      formId={formId}
      onOpenChange={onOpenChange}
      open={open}
      pending={create.isPending}
      pendingLabel={t("pending")}
      submitLabel={t("submit")}
      title={t("title")}
    >
      <FormProvider {...form}>
        <form className="grid gap-4" id={formId} onSubmit={onSubmit}>
          <FormInputField
            autoComplete="off"
            control={form.control}
            label={t("nameLabel")}
            name="name"
          />
          {create.error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{create.error.message}</AlertDescription>
            </Alert>
          )}
        </form>
      </FormProvider>
    </FormDialog>
  );
}
