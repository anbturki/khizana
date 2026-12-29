"use client";

import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@anbase/components";
import { MAILBOX_LIMITS } from "@khizana/mini-app-mailbox";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { AddressItem, SendResult } from "@/features/mailbox/api";
import { useSendMessage } from "@/features/mailbox/hooks";
import {
  type ComposeDraft,
  emptyRecipients,
  type RecipientField as Field,
  RECIPIENT_FIELDS,
  type RecipientEntry,
  readyToSend,
} from "@/features/mailbox/sending";
import { RecipientField } from "./recipient-field";
import { SendFailureNote } from "./send-failure-note";
import { MAILBOX_TONE } from "./tone";

const MIN_ENTRIES: Record<Field, number> = { to: 1, cc: 0, bcc: 0 };

export interface ComposeFormProps {
  readonly senders: readonly AddressItem[];
  readonly onSent: (result: SendResult) => void;
}

/** Plain text only: the web app never composes HTML mail. */
export function ComposeForm({ senders, onSent }: ComposeFormProps) {
  const t = useTranslations("mailbox.compose");
  const send = useSendMessage();
  const subjectId = useId();
  const textId = useId();
  const [draft, setDraft] = useState<ComposeDraft>({
    fromAddressId: senders[0]?.id ?? null,
    recipients: emptyRecipients(),
    subject: "",
    text: "",
  });
  const input = readyToSend(draft);

  function submit() {
    if (input === null) return;
    send.mutate(input, { onSuccess: onSent });
  }

  function setRecipients(field: Field, entries: readonly RecipientEntry[]) {
    setDraft((prior) => ({ ...prior, recipients: { ...prior.recipients, [field]: entries } }));
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <FromSelect
        onChange={(fromAddressId) => setDraft((prior) => ({ ...prior, fromAddressId }))}
        senders={senders}
        value={draft.fromAddressId}
      />
      {RECIPIENT_FIELDS.map((field) => (
        <RecipientField
          entries={draft.recipients[field]}
          field={field}
          key={field}
          minEntries={MIN_ENTRIES[field]}
          onChange={(entries) => setRecipients(field, entries)}
        />
      ))}
      <div className="flex flex-col gap-1">
        <Label htmlFor={subjectId}>{t("subject")}</Label>
        <Input
          id={subjectId}
          maxLength={MAILBOX_LIMITS.subjectMax}
          onChange={(event) => setDraft((prior) => ({ ...prior, subject: event.target.value }))}
          value={draft.subject}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={textId}>{t("text")}</Label>
        <Textarea
          id={textId}
          onChange={(event) => setDraft((prior) => ({ ...prior, text: event.target.value }))}
          rows={8}
          value={draft.text}
        />
      </div>
      {send.isError ? <SendFailureNote error={send.error} /> : null}
      <div className="flex justify-end">
        <Button
          className={MAILBOX_TONE.strong}
          disabled={input === null || send.isPending}
          type="submit"
        >
          {send.isPending ? t("sending") : t("send")}
        </Button>
      </div>
    </form>
  );
}

interface FromSelectProps {
  readonly senders: readonly AddressItem[];
  readonly value: string | null;
  readonly onChange: (addressId: string) => void;
}

function FromSelect({ senders, value, onChange }: FromSelectProps) {
  const t = useTranslations("mailbox.compose");
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{t("from")}</Label>
      <Select onValueChange={onChange} value={value ?? undefined}>
        <SelectTrigger className="min-w-0" id={id}>
          <SelectValue placeholder={t("chooseFrom")} />
        </SelectTrigger>
        <SelectContent>
          {senders.map((sender) => (
            <SelectItem key={sender.id} value={sender.id}>
              {sender.address}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
