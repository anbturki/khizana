"use client";

import { Alert, AlertDescription, FormDialog } from "@anbase/components";
import { FormField, FormProvider, FormSelectField, useZodForm } from "@anbase/forms";
import { ACTIVATION_POLICIES, HOST_PERMISSIONS, MINI_APP_AUDIENCES } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { z } from "zod";
import type { CatalogEntry } from "@/features/apps/api";
import { useInstallApp } from "@/features/apps/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { PermissionChoices } from "./permission-choices";

const installSchema = z.object({
  audience: z.enum(MINI_APP_AUDIENCES),
  activationPolicy: z.enum(ACTIVATION_POLICIES),
  optional: z.array(z.enum(HOST_PERMISSIONS)),
});

const DEFAULT_ACTIVATION = "default_on" satisfies (typeof ACTIVATION_POLICIES)[number];

const DEFAULTS = {
  audience: MINI_APP_AUDIENCES[0],
  activationPolicy: DEFAULT_ACTIVATION,
  optional: [],
} satisfies z.input<typeof installSchema>;

export interface InstallAppDialogProps {
  readonly entry: CatalogEntry;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function InstallAppDialog({ entry, open, onOpenChange }: InstallAppDialogProps) {
  const t = useTranslations("apps");
  const common = useTranslations("common");
  const formId = useId();
  const { workspace } = useWorkspace();
  const install = useInstallApp(workspace.id);
  const form = useZodForm(installSchema, { defaultValues: DEFAULTS });

  const audienceOptions = MINI_APP_AUDIENCES.map((value) => ({
    value,
    label: t(`audienceOptions.${value}`),
  }));
  const activationOptions = ACTIVATION_POLICIES.map((value) => ({
    value,
    label: t(`activationOptions.${value}`),
  }));

  const onSubmit = form.handleSubmit(({ audience, activationPolicy, optional }) =>
    install.mutate(
      {
        app: entry.app,
        audience,
        activationPolicy,
        grant: [...entry.permissions.required, ...optional],
      },
      { onSuccess: () => onOpenChange(false) },
    ),
  );

  return (
    <FormDialog
      cancelLabel={common("cancel")}
      description={t("installDescription")}
      formId={formId}
      onOpenChange={onOpenChange}
      open={open}
      pending={install.isPending}
      pendingLabel={t("installing")}
      submitLabel={t("install")}
      title={t("installTitle", { name: entry.name })}
    >
      <FormProvider {...form}>
        <form className="grid gap-4" id={formId} onSubmit={onSubmit}>
          <FormSelectField
            control={form.control}
            label={t("audience")}
            name="audience"
            options={audienceOptions}
          />
          <FormSelectField
            control={form.control}
            label={t("activation")}
            name="activationPolicy"
            options={activationOptions}
          />
          <FormField
            control={form.control}
            name="optional"
            render={({ field }) => (
              <PermissionChoices
                onChange={field.onChange}
                permissions={entry.permissions}
                value={field.value}
              />
            )}
          />
          {install.error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{install.error.message}</AlertDescription>
            </Alert>
          )}
        </form>
      </FormProvider>
    </FormDialog>
  );
}
