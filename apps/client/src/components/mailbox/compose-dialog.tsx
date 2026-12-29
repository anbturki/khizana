"use client";

import { DialogBody, DialogContent, DialogRoot, DialogTitle } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { AddressItem, SendResult as Result } from "@/features/mailbox/api";
import { ComposeForm } from "./compose-form";
import { SendResult } from "./send-result";

// Bounded by the window with a margin, so the form scrolls inside it; no viewport units.
const CONTENT_CLASS = "flex flex-col gap-4 bg-card shadow-(--shadow-float) sm:max-w-lg";
const MAX_HEIGHT = "calc(100% - 3rem)";

export interface ComposeDialogProps {
  readonly senders: readonly AddressItem[];
  readonly onClose: () => void;
  readonly onView: (sentId: string) => void;
}

/** `?compose`: a new plain-text message from one of the member's own addresses. */
export function ComposeDialog({ senders, onClose, onView }: ComposeDialogProps) {
  const t = useTranslations("mailbox.compose");
  const [result, setResult] = useState<Result | null>(null);
  return (
    <DialogRoot onOpenChange={(open) => open || onClose()} open>
      <DialogContent aria-describedby={undefined} className={CONTENT_CLASS} maxHeight={MAX_HEIGHT}>
        <DialogTitle className="pr-8 font-semibold text-base">
          {result === null ? t("title") : t("resultTitle")}
        </DialogTitle>
        <DialogBody className="content-start gap-4 pb-1">
          <ComposeBody
            onClose={onClose}
            onSent={setResult}
            onView={onView}
            result={result}
            senders={senders}
          />
        </DialogBody>
      </DialogContent>
    </DialogRoot>
  );
}

interface ComposeBodyProps extends ComposeDialogProps {
  readonly result: Result | null;
  readonly onSent: (result: Result) => void;
}

function ComposeBody({ senders, result, onSent, onClose, onView }: ComposeBodyProps) {
  const t = useTranslations("mailbox.compose");
  if (result !== null) return <SendResult onDone={onClose} onView={onView} result={result} />;
  if (senders.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 py-6 text-center">
        <p className="font-medium text-sm">{t("noSenderTitle")}</p>
        <p className="text-muted-foreground text-sm">{t("noSenderText")}</p>
      </div>
    );
  }
  return <ComposeForm onSent={onSent} senders={senders} />;
}
