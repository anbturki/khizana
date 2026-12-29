"use client";

import {
  Button,
  Checkbox,
  DialogBody,
  DialogContent,
  DialogRoot,
  DialogTitle,
  Input,
  Label,
} from "@anbase/components";
import { domainNameSchema, MAILBOX_LIMITS } from "@khizana/mini-app-mailbox";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useAddDomain } from "@/features/mailbox/hooks";
import { MAILBOX_TONE } from "./tone";

const CONTENT_CLASS = "flex flex-col gap-4 bg-card shadow-(--shadow-float) sm:max-w-md";

/** `?add-domain`: a domain is added by name; its DNS setup is shown once that screen exists. */
export function AddDomainDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("mailbox.addDomain");
  const add = useAddDomain();
  const nameId = useId();
  const defaultId = useId();
  const [name, setName] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  const parsed = domainNameSchema.safeParse(name);
  const showInvalid = name.trim() !== "" && !parsed.success;

  function submit() {
    if (!parsed.success) return;
    add.mutate({ name: parsed.data, makeDefault }, { onSuccess: onClose });
  }

  return (
    <DialogRoot onOpenChange={(open) => open || onClose()} open>
      <DialogContent aria-describedby={undefined} className={CONTENT_CLASS}>
        <DialogTitle className="pr-8 font-semibold text-base">{t("title")}</DialogTitle>
        <DialogBody className="content-start gap-4 pb-1">
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div className="flex flex-col gap-1">
              <Label htmlFor={nameId}>{t("name")}</Label>
              <Input
                aria-invalid={showInvalid}
                autoCapitalize="none"
                autoComplete="off"
                autoFocus
                id={nameId}
                maxLength={MAILBOX_LIMITS.domainMax}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("placeholder")}
                spellCheck={false}
                value={name}
              />
              {showInvalid ? <p className="text-destructive text-xs">{t("invalid")}</p> : null}
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                checked={makeDefault}
                id={defaultId}
                onCheckedChange={(checked) => setMakeDefault(checked === true)}
              />
              <Label htmlFor={defaultId}>{t("makeDefault")}</Label>
            </div>
            {add.isError ? <p className="text-destructive text-sm">{add.error.message}</p> : null}
            <div className="flex justify-end">
              <Button
                className={MAILBOX_TONE.strong}
                disabled={!parsed.success || add.isPending}
                type="submit"
              >
                {t("add")}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </DialogRoot>
  );
}
