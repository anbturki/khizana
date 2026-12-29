import { Button, DialogClose } from "@anbase/components";
import { useTranslations } from "next-intl";

export interface ReviewFooterProps {
  /** Null when the viewer may only look. */
  readonly submitLabel: string | null;
  readonly submitDisabled: boolean;
  readonly pending: boolean;
  readonly onSubmit: () => void;
}

/** Pinned to the bottom of the phone screen, stacked; an end-aligned row in the dialog. */
export function ReviewFooter({
  submitLabel,
  submitDisabled,
  pending,
  onSubmit,
}: ReviewFooterProps) {
  const t = useTranslations("review");
  const dismissLabel = submitLabel === null ? t("close") : t("cancel");
  return (
    <div className="flex flex-col-reverse gap-2 bg-card px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:flex-row md:justify-end md:p-0">
      <DialogClose asChild>
        <Button
          className="bg-background font-semibold text-foreground hover:bg-muted"
          disabled={pending}
          rounded="xl"
          variant="ghost"
        >
          {dismissLabel}
        </Button>
      </DialogClose>
      {submitLabel === null ? null : (
        <Button
          className="font-semibold"
          disabled={submitDisabled || pending}
          onClick={onSubmit}
          rounded="xl"
          type="button"
        >
          {pending ? t("saving") : submitLabel}
        </Button>
      )}
    </div>
  );
}
