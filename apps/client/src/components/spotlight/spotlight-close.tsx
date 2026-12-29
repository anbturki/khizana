import { DialogClose } from "@anbase/components";
import { cn } from "@anbase/ui";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";

/** Phones have no Escape key, so the full-screen spotlight gets a close button. */
export function SpotlightClose() {
  const t = useTranslations("spotlight");
  return (
    <DialogClose
      aria-label={t("close")}
      className={cn("flex rounded-lg bg-background p-2 text-foreground md:hidden", FOCUS_RING)}
    >
      <X aria-hidden className="size-4" />
    </DialogClose>
  );
}
