"use client";

import { useAuthConfig, useAuthMethod } from "@anbase/auth-ui";
import { Alert, AlertDescription, Button } from "@anbase/components";
import { FormInputField, FormProvider, useZodForm } from "@anbase/forms";
import { Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { z } from "zod";

export interface EmailStepProps {
  readonly defaultEmail: string;
  readonly callbackUrl: string;
  readonly onCodeSent: (email: string) => void;
  readonly onLinkSent: (email: string) => void;
}

/** One email field: a code is the primary way in when offered, an emailed link the fallback. */
export function EmailStep({ defaultEmail, callbackUrl, onCodeSent, onLinkSent }: EmailStepProps) {
  const t = useTranslations("signIn");
  const { errorMessage } = useAuthConfig();
  const emailCode = useAuthMethod("emailCode");
  const emailLink = useAuthMethod("emailLink");
  const schema = useMemo(() => z.object({ email: z.email(t("invalidEmail")) }), [t]);
  const form = useZodForm(schema, { defaultValues: { email: defaultEmail } });
  const { isSubmitting, errors } = form.formState;

  const sendCode = form.handleSubmit(async ({ email }) => {
    if (emailCode === null) return;
    const { error } = await emailCode.send({ identifier: email });
    if (error !== null) {
      form.setError("root", { message: errorMessage(error) });
      return;
    }
    onCodeSent(email);
  });

  const sendLink = form.handleSubmit(async ({ email }) => {
    if (emailLink === null) return;
    const { error } = await emailLink.send({ identifier: email, callbackUrl });
    if (error !== null) {
      form.setError("root", { message: errorMessage(error) });
      return;
    }
    onLinkSent(email);
  });

  const linkIsPrimary = emailCode === null;
  const submitLabel = linkIsPrimary ? t("sendLinkOnly") : t("sendCode");
  const offersLinkFallback = !linkIsPrimary && emailLink !== null;

  return (
    <FormProvider {...form}>
      <form className="grid gap-3" noValidate onSubmit={linkIsPrimary ? sendLink : sendCode}>
        <FormInputField
          autoComplete="email"
          control={form.control}
          inputMode="email"
          label={t("emailLabel")}
          name="email"
          type="email"
        />
        {errors.root === undefined ? null : (
          <Alert variant="destructive">
            <AlertDescription>{errors.root.message}</AlertDescription>
          </Alert>
        )}
        <Button disabled={isSubmitting} type="submit">
          <Mail aria-hidden />
          {submitLabel}
        </Button>
        {offersLinkFallback ? (
          <Button disabled={isSubmitting} onClick={sendLink} type="button" variant="link">
            {t("sendLink")}
          </Button>
        ) : null}
      </form>
    </FormProvider>
  );
}
