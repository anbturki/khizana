import { DialogClose } from "@anbase/components";
import { cn } from "@anbase/ui";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";

export function DialogCloseButton() {
  const t = useTranslations("addApps");
  return (
    <DialogClose
      aria-label={t("close")}
      className={cn("flex rounded-lg bg-background p-2", FOCUS_RING)}
    >
      <X aria-hidden className="size-4" />
    </DialogClose>
  );
}
