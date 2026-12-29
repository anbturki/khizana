"use client";

import { Card, CardContent, CardDescription, CardHeader } from "@anbase/components";
import { useTranslations } from "next-intl";

const SIGN_IN_LINK_COMMAND = "npx khizana sign-in-link";

/** Shown when no mail provider and no other way in is set up, so nothing here could send a code. */
export function NoEmailCard() {
  const t = useTranslations("signIn.noEmail");
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <h1 className="font-semibold text-lg">{t("title")}</h1>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <code className="block rounded-md bg-muted px-3 py-2 text-sm" dir="ltr">
          {SIGN_IN_LINK_COMMAND}
        </code>
      </CardContent>
    </Card>
  );
}
