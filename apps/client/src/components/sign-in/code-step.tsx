"use client";

import { type AuthPort, resolveRedirect, useAuthConfig } from "@anbase/auth-ui";
import { Button, Label } from "@anbase/components";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@anbase/components/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useCooldown } from "./use-cooldown";

export const RESEND_COOLDOWN_SECONDS = 30;
const NON_DIGITS = /\D/g;

type EmailCodeMethod = NonNullable<AuthPort["emailCode"]>;

export interface CodeStepProps {
  readonly email: string;
  readonly emailCode: EmailCodeMethod;
  readonly onChangeEmail: () => void;
}

function digitsOnly(pasted: string): string {
  return pasted.replace(NON_DIGITS, "");
}

export function CodeStep({ email, emailCode, onChangeEmail }: CodeStepProps) {
  const t = useTranslations("signIn");
  const { errorMessage, redirect, emailCode: codeConfig } = useAuthConfig();
  const inputId = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [verifying, setVerifying] = useState(false);
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS);
  const complete = code.length === codeConfig.length;

  async function verify(submitted: string) {
    setVerifying(true);
    setError(null);
    const result = await emailCode.verify({ identifier: email, code: submitted });
    if (result.error !== null) {
      setVerifying(false);
      setCode("");
      setError(errorMessage(result.error));
      return;
    }
    window.location.assign(resolveRedirect(redirect, new URL(window.location.href)));
  }

  async function resend() {
    setError(null);
    setNotice("");
    const result = await emailCode.send({ identifier: email });
    if (result.error !== null) {
      setError(errorMessage(result.error));
      return;
    }
    setCode("");
    setNotice(t("codeResent"));
    cooldown.restart();
  }

  const coolingDown = cooldown.remaining > 0;
  const resendLabel = coolingDown ? t("resendIn", { seconds: cooldown.remaining }) : t("resend");

  return (
    <div className="grid gap-4">
      <p className="text-center text-muted-foreground text-sm">
        {t.rich("codeSentTo", {
          email,
          b: (chunks) => <strong className="text-foreground">{chunks}</strong>,
        })}
      </p>
      <div className="grid justify-items-center gap-2">
        <Label htmlFor={inputId}>{t("codeLabel")}</Label>
        <InputOTP
          autoComplete="one-time-code"
          autoFocus
          containerClassName="justify-center"
          disabled={verifying}
          id={inputId}
          inputMode="numeric"
          maxLength={codeConfig.length}
          onChange={setCode}
          onComplete={verify}
          pasteTransformer={digitsOnly}
          pattern={REGEXP_ONLY_DIGITS}
          value={code}
        >
          <InputOTPGroup dir="ltr">
            {Array.from({ length: codeConfig.length }, (_, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: slots are fixed positions, never reordered.
              <InputOTPSlot index={index} key={index} size="lg" />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </div>
      <div className="grid text-center text-sm">
        <p className="text-muted-foreground" role="status">
          {notice}
        </p>
        <p className="text-destructive" role="alert">
          {error ?? ""}
        </p>
      </div>
      <Button disabled={verifying || !complete} onClick={() => verify(code)} type="button">
        {verifying ? t("verifying") : t("verify")}
      </Button>
      <div className="flex flex-wrap items-center justify-center gap-1">
        <Button disabled={coolingDown} onClick={resend} size="sm" type="button" variant="ghost">
          {resendLabel}
        </Button>
        <Button onClick={onChangeEmail} size="sm" type="button" variant="ghost">
          {t("changeEmail")}
        </Button>
      </div>
    </div>
  );
}
