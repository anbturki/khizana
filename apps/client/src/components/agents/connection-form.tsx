"use client";

import { Alert, AlertDescription } from "@anbase/components";
import { FormField, FormInputField, FormProvider, useZodForm } from "@anbase/forms";
import { OPERATION_ACCESS, type OperationAccess } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { z } from "zod";
import { CheckboxGroup } from "@/components/forms/checkbox-group";
import { CONNECTION_NAME_MAX_CHARS, type CreateConnectionInput } from "@/features/agents/api";

const DEFAULT_SCOPES: OperationAccess[] = ["read"];

export interface ConnectableApp {
  readonly app: string;
  readonly name: string;
}

export interface ConnectionFormProps {
  readonly formId: string;
  readonly apps: readonly ConnectableApp[];
  readonly error: string | null;
  readonly onSubmit: (input: CreateConnectionInput) => void;
}

export function ConnectionForm({ formId, apps, error, onSubmit }: ConnectionFormProps) {
  const t = useTranslations("agents");
  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t("nameRequired"))
          .max(CONNECTION_NAME_MAX_CHARS, t("nameTooLong", { max: CONNECTION_NAME_MAX_CHARS })),
        scopes: z.array(z.enum(OPERATION_ACCESS)).min(1, t("scopeRequired")),
        miniApps: z.array(z.string()),
      }),
    [t],
  );
  const form = useZodForm(schema, {
    defaultValues: { name: "", scopes: DEFAULT_SCOPES, miniApps: [] },
  });
  const scopeOptions = OPERATION_ACCESS.map((scope) => ({
    value: scope,
    label: t(`scope.${scope}`),
  }));
  const appOptions = apps.map(({ app, name }) => ({ value: app, label: name }));

  return (
    <FormProvider {...form}>
      <form className="grid gap-4" id={formId} onSubmit={form.handleSubmit(onSubmit)}>
        <FormInputField
          autoComplete="off"
          control={form.control}
          description={t("nameHint")}
          label={t("nameLabel")}
          name="name"
        />
        <FormField
          control={form.control}
          name="scopes"
          render={({ field, fieldState }) => (
            <CheckboxGroup
              error={fieldState.error?.message}
              legend={t("scopes")}
              onChange={field.onChange}
              options={scopeOptions}
              value={field.value}
            />
          )}
        />
        {appOptions.length ? (
          <FormField
            control={form.control}
            name="miniApps"
            render={({ field }) => (
              <CheckboxGroup
                description={t("appsHint")}
                legend={t("appsLabel")}
                onChange={field.onChange}
                options={appOptions}
                value={field.value}
              />
            )}
          />
        ) : null}
        {error === null ? null : (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </form>
    </FormProvider>
  );
}
