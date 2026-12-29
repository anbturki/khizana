"use client";

import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogRoot,
  DialogTitle,
} from "@anbase/components";
import { useTranslations } from "next-intl";
import { CreateSpaceForm } from "./create-space-form";

/** Names a new space; creating it opens the space's first page. */
export function NewSpaceDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("pages");
  function onOpenChange(open: boolean) {
    if (!open) onClose();
  }
  return (
    <DialogRoot onOpenChange={onOpenChange} open>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("home.newSpace")}</DialogTitle>
          <DialogDescription>{t("emptyDescription")}</DialogDescription>
        </DialogHeader>
        <CreateSpaceForm />
      </DialogContent>
    </DialogRoot>
  );
}
