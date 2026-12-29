"use client";

import { Alert, AlertDescription, AlertTitle } from "@anbase/components";
import { KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { claudeCodeCommand } from "@/lib/mcp-config";
import { CopyField } from "./copy-field";

export interface ConnectionKeyRevealProps {
  readonly apiKey: string;
  readonly serverUrl: string;
}

/** The new key, shown this once: it lives only in the dialog's state and is gone when it closes. */
export function ConnectionKeyReveal({ apiKey, serverUrl }: ConnectionKeyRevealProps) {
  const t = useTranslations("agents");
  return (
    <div className="grid gap-4">
      <Alert variant="warning">
        <KeyRound aria-hidden />
        <AlertTitle>{t("keyTitle")}</AlertTitle>
        <AlertDescription>{t("keyWarning")}</AlertDescription>
      </Alert>
      <CopyField label={t("keyLabel")} value={apiKey} />
      <CopyField label={t("serverUrl")} value={serverUrl} />
      <CopyField label={t("claudeCode")} value={claudeCodeCommand(serverUrl, apiKey)} />
    </div>
  );
}
