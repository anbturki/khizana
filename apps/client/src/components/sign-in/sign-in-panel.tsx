"use client";

import { useAuthMethod } from "@anbase/auth-ui";
import { Card, CardContent, CardDescription, CardHeader, Separator } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type OAuthProvider, OAuthProviderRow } from "@/components/auth/oauth-provider-row";
import { useReturnPath } from "@/components/auth/use-return-path";
import { CodeStep } from "./code-step";
import { EmailStep } from "./email-step";
import { LinkStep } from "./link-step";
import { EMAIL_STEP, type SignInStep, STEP } from "./sign-in-steps";

const PROVIDERS: OAuthProvider[] = [{ id: "google", label: "Google" }];

function OrDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-muted-foreground text-xs">
      <Separator className="flex-1" />
      {label}
      <Separator className="flex-1" />
    </div>
  );
}

function StepBody({ step, onStep }: { step: SignInStep; onStep: (step: SignInStep) => void }) {
  const returnPath = useReturnPath();
  const emailCode = useAuthMethod("emailCode");
  const [lastEmail, setLastEmail] = useState("");
  const toEmail = () => onStep(EMAIL_STEP);
  const reached = (next: SignInStep & { email: string }) => {
    setLastEmail(next.email);
    onStep(next);
  };

  if (step.kind === STEP.code && emailCode !== null) {
    return <CodeStep email={step.email} emailCode={emailCode} onChangeEmail={toEmail} />;
  }
  if (step.kind === STEP.link) return <LinkStep email={step.email} onChangeEmail={toEmail} />;
  return (
    <EmailStep
      callbackUrl={returnPath}
      defaultEmail={lastEmail}
      onCodeSent={(email) => reached({ kind: STEP.code, email })}
      onLinkSent={(email) => reached({ kind: STEP.link, email })}
    />
  );
}

interface EnabledMethods {
  readonly google: boolean;
  readonly code: boolean;
  readonly link: boolean;
}

function descriptionKey({ google, code, link }: EnabledMethods) {
  if (code) return google ? "description" : "descriptionCode";
  if (link) return google ? "descriptionGoogleOrLink" : "descriptionLink";
  return "descriptionGoogle";
}

export function SignInPanel() {
  const t = useTranslations("signIn");
  const returnPath = useReturnPath();
  const [step, setStep] = useState<SignInStep>(EMAIL_STEP);
  const enabled: EnabledMethods = {
    google: useAuthMethod("social") !== null,
    code: useAuthMethod("emailCode") !== null,
    link: useAuthMethod("emailLink") !== null,
  };
  const byEmail = enabled.code || enabled.link;
  const onEmailStep = step.kind === STEP.email;
  const offersBoth = enabled.google && byEmail;
  const title = onEmailStep ? t("title") : t("checkEmail");

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <h1 className="font-semibold text-lg">{title}</h1>
        {onEmailStep ? <CardDescription>{t(descriptionKey(enabled))}</CardDescription> : null}
      </CardHeader>
      <CardContent className="grid gap-6">
        {onEmailStep ? <OAuthProviderRow callbackUrl={returnPath} providers={PROVIDERS} /> : null}
        {onEmailStep && offersBoth ? <OrDivider label={t("or")} /> : null}
        {byEmail ? <StepBody onStep={setStep} step={step} /> : null}
      </CardContent>
    </Card>
  );
}
