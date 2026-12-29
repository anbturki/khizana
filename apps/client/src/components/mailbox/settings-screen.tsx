"use client";

import { Button } from "@anbase/components";
import { MAILBOX_APP_ID, mailboxManifest } from "@khizana/mini-app-mailbox";
import { useTranslations } from "next-intl";
import { DataTransfer } from "@/components/apps/data-transfer";
import { canManageMailbox } from "@/features/mailbox/agents";
import { mailboxKeys } from "@/features/mailbox/keys";
import { MAILBOX_PARAMS } from "@/features/mailbox/params";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { isOverlayOpen } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { AddDomainDialog } from "./add-domain-dialog";
import { AppSettingsForm } from "./app-settings-form";
import { DomainList } from "./domain-list";
import { Screen, ScreenHead, SectionTitle } from "./screen";
import { MAILBOX_TONE } from "./tone";

const TRANSFER_REFRESH = [mailboxKeys.all] as const;

export function SettingsScreen() {
  const t = useTranslations("mailbox.settings");
  const { workspace } = useWorkspace();
  const addDomain = useOverlay(MAILBOX_PARAMS.addDomain);
  const owner = canManageMailbox(workspace.role);
  const transfers = mailboxManifest.dataTransfer;
  return (
    <Screen>
      <ScreenHead title={t("title")} />
      <section className="flex flex-col gap-2">
        <SectionTitle
          aside={
            owner ? (
              <Button
                className={MAILBOX_TONE.strong}
                onClick={() => addDomain.open()}
                size="sm"
                type="button"
              >
                {t("addDomain")}
              </Button>
            ) : undefined
          }
        >
          {t("domains")}
        </SectionTitle>
        <DomainList canManage={owner} />
      </section>
      <section className="flex flex-col gap-2">
        <SectionTitle>{t("limits")}</SectionTitle>
        {owner ? (
          <AppSettingsForm />
        ) : (
          <p className="text-muted-foreground text-sm">{t("ownerOnly")}</p>
        )}
      </section>
      {transfers === undefined ? null : (
        <section className="flex flex-col gap-2">
          <SectionTitle>{t("transfer")}</SectionTitle>
          <DataTransfer
            app={MAILBOX_APP_ID}
            invalidateKeys={TRANSFER_REFRESH}
            transfers={transfers}
          />
        </section>
      )}
      {owner && isOverlayOpen(addDomain.params, MAILBOX_PARAMS.addDomain) ? (
        <AddDomainDialog onClose={addDomain.close} />
      ) : null}
    </Screen>
  );
}
