"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { DomainItem } from "@/features/mailbox/api";
import { useCheckDomain, useRemoveDomain, useSetDefaultDomain } from "@/features/mailbox/hooks";

/** Owners only: look the records up now, make the domain the default, or remove it. */
export function DomainActions({ domain }: { domain: DomainItem }) {
  const t = useTranslations("mailbox.domains");
  const common = useTranslations("common");
  const check = useCheckDomain();
  const setDefault = useSetDefaultDomain();
  const remove = useRemoveDomain();
  const [confirming, setConfirming] = useState(false);
  const failure = check.error ?? setDefault.error;
  return (
    <>
      <div className="flex flex-wrap gap-1">
        <Button
          disabled={check.isPending}
          onClick={() => check.mutate(domain.name)}
          size="sm"
          type="button"
          variant="ghost"
        >
          {check.isPending ? t("checking") : t("check")}
        </Button>
        {domain.isDefault ? null : (
          <Button
            disabled={setDefault.isPending}
            onClick={() => setDefault.mutate(domain.name)}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("makeDefault")}
          </Button>
        )}
        <Button onClick={() => setConfirming(true)} size="sm" type="button" variant="ghost">
          {t("remove")}
        </Button>
      </div>
      {failure === null ? null : (
        <p className="w-full text-destructive text-xs" role="alert">
          {failure.message}
        </p>
      )}
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("remove")}
        description={t("removeText")}
        error={remove.isError ? remove.error.message : null}
        onConfirm={() => remove.mutate(domain.name, { onSuccess: () => setConfirming(false) })}
        onOpenChange={setConfirming}
        open={confirming}
        pending={remove.isPending}
        pendingLabel={t("removing")}
        title={t("removeTitle", { name: domain.name })}
        variant="destructive"
      />
    </>
  );
}
