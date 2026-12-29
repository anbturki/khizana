"use client";

import { Button, Input, Label } from "@anbase/components";
import {
  MAILBOX_APP_ID,
  type MailboxSettings,
  mailboxSettingsSchema,
} from "@khizana/mini-app-mailbox";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useConfigureApp, useInstallations } from "@/features/apps/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { MAILBOX_TONE } from "./tone";

const SETTING_KEYS = [
  "retentionDays",
  "addressCapPerAgent",
  "sendQuotaPerHour",
] as const satisfies readonly (keyof MailboxSettings)[];
type SettingKey = (typeof SETTING_KEYS)[number];
type Draft = Record<SettingKey, string>;

function boundsOf(key: SettingKey) {
  const field = mailboxSettingsSchema.shape[key].unwrap();
  return { min: field.minValue ?? undefined, max: field.maxValue ?? undefined };
}

function draftOf(settings: MailboxSettings): Draft {
  return {
    retentionDays: String(settings.retentionDays),
    addressCapPerAgent: String(settings.addressCapPerAgent),
    sendQuotaPerHour: String(settings.sendQuotaPerHour),
  };
}

function parseDraft(draft: Draft) {
  return mailboxSettingsSchema.safeParse({
    retentionDays: Number(draft.retentionDays),
    addressCapPerAgent: Number(draft.addressCapPerAgent),
    sendQuotaPerHour: Number(draft.sendQuotaPerHour),
  });
}

/** Owners only: the host shows an app's settings to owners and checks them against its schema. */
export function AppSettingsForm() {
  const { workspace } = useWorkspace();
  const installations = useInstallations(workspace.id);
  const stored = installations.data?.data.find((item) => item.app === MAILBOX_APP_ID)?.settings;
  if (installations.data === undefined) return null;
  const saved = mailboxSettingsSchema.safeParse(stored ?? {});
  const current = saved.success ? saved.data : mailboxSettingsSchema.parse({});
  return <SettingsDraft current={current} key={JSON.stringify(current)} />;
}

function SettingsDraft({ current }: { current: MailboxSettings }) {
  const t = useTranslations("mailbox.limits");
  const { workspace } = useWorkspace();
  const configure = useConfigureApp(workspace.id);
  const [draft, setDraft] = useState<Draft>(() => draftOf(current));
  const parsed = parseDraft(draft);
  const changed = JSON.stringify(draft) !== JSON.stringify(draftOf(current));

  function save() {
    if (!parsed.success) return;
    configure.mutate({ app: MAILBOX_APP_ID, settings: parsed.data });
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3">
        {SETTING_KEYS.map((key) => (
          <NumberField
            key={key}
            label={t(key)}
            onChange={(value) => setDraft((prior) => ({ ...prior, [key]: value }))}
            settingKey={key}
            value={draft[key]}
          />
        ))}
      </div>
      {parsed.success ? null : <p className="text-destructive text-xs">{t("invalid")}</p>}
      {configure.isError ? (
        <p className="text-destructive text-sm">{configure.error.message}</p>
      ) : null}
      <div className="flex justify-end">
        <Button
          className={MAILBOX_TONE.strong}
          disabled={!changed || !parsed.success || configure.isPending}
          size="sm"
          type="submit"
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

interface NumberFieldProps {
  readonly settingKey: SettingKey;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function NumberField({ settingKey, label, value, onChange }: NumberFieldProps) {
  const id = useId();
  const { min, max } = boundsOf(settingKey);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="numeric"
        max={max}
        min={min}
        onChange={(event) => onChange(event.target.value)}
        step={1}
        type="number"
        value={value}
      />
    </div>
  );
}
