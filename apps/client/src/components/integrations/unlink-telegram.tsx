"use client";

import { Button, ConfirmDialog } from "@anbase/components";
import { Unlink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useUnlinkTelegram } from "@/features/integrations/hooks";

export function UnlinkTelegram() {
  const t = useTranslations("telegramLink");
  const common = useTranslations("common");
  const unlink = useUnlinkTelegram();
  const [confirming, setConfirming] = useState(false);

  const handleConfirm = () => unlink.mutate(undefined, { onSuccess: () => setConfirming(false) });

  return (
    <>
      <Button onClick={() => setConfirming(true)} rounded="xl" type="button" variant="outline">
        <Unlink aria-hidden />
        {t("unlink")}
      </Button>
      <ConfirmDialog
        cancelLabel={common("cancel")}
        confirmLabel={t("unlink")}
        description={t("unlinkDescription")}
        error={unlink.error?.message ?? null}
        onConfirm={handleConfirm}
        onOpenChange={setConfirming}
        open={confirming}
        pending={unlink.isPending}
        pendingLabel={t("unlinking")}
        title={t("unlinkTitle")}
        variant="destructive"
      />
    </>
  );
}
