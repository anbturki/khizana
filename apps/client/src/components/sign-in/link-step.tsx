"use client";

import { Button } from "@anbase/components";
import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";

export interface LinkStepProps {
  readonly email: string;
  readonly onChangeEmail: () => void;
}

export function LinkStep({ email, onChangeEmail }: LinkStepProps) {
  const t = useTranslations("signIn");
  return (
    <div className="grid justify-items-center gap-4 text-center">
      <MailCheck aria-hidden className="size-8 text-primary" />
      <p className="text-muted-foreground text-sm" role="status">
        {t.rich("linkSentTo", {
          email,
          b: (chunks) => <strong className="text-foreground">{chunks}</strong>,
        })}
      </p>
      <Button onClick={onChangeEmail} size="sm" type="button" variant="ghost">
        {t("changeEmail")}
      </Button>
    </div>
  );
}
