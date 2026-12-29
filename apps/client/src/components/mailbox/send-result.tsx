"use client";

import { Button } from "@anbase/components";
import { CircleCheck, CircleX } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SendResult as Result } from "@/features/mailbox/api";
import { SectionTitle } from "./screen";
import { MAILBOX_TONE } from "./tone";

export interface SendResultProps {
  readonly result: Result;
  readonly onDone: () => void;
  readonly onView: (sentId: string) => void;
}

/** Which recipients the mail service took and which it refused, one by one. */
export function SendResult({ result, onDone, onView }: SendResultProps) {
  const t = useTranslations("mailbox.compose");
  const kept = result.id;
  return (
    <div className="flex flex-col gap-3">
      <RecipientOutcome accepted label={t("accepted")} list={result.accepted} />
      <RecipientOutcome accepted={false} label={t("rejected")} list={result.rejected} />
      {kept === null ? <p className="text-muted-foreground text-xs">{t("notKept")}</p> : null}
      <div className="flex justify-end gap-1.5">
        {kept === null ? null : (
          <Button onClick={() => onView(kept)} type="button" variant="ghost">
            {t("view")}
          </Button>
        )}
        <Button className={MAILBOX_TONE.strong} onClick={onDone} type="button">
          {t("done")}
        </Button>
      </div>
    </div>
  );
}

interface RecipientOutcomeProps {
  readonly label: string;
  readonly list: readonly string[];
  readonly accepted: boolean;
}

function RecipientOutcome({ label, list, accepted }: RecipientOutcomeProps) {
  if (list.length === 0) return null;
  const Icon = accepted ? CircleCheck : CircleX;
  const tone = accepted ? "text-ink-indigo" : "text-destructive";
  return (
    <section className="flex flex-col gap-1">
      <SectionTitle>{label}</SectionTitle>
      <ul className="flex flex-col gap-0.5 text-sm">
        {list.map((recipient) => (
          <li className="flex min-w-0 items-center gap-2" key={recipient}>
            <Icon aria-hidden className={`size-4 shrink-0 ${tone}`} />
            <span className="min-w-0 break-all">{recipient}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
