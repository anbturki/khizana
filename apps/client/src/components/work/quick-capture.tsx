"use client";

import { Button, Input } from "@anbase/components";
import { WORK_LIMITS } from "@khizana/shared/work";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCaptureTask } from "@/features/work/hooks";

/** One line that drops a task into the project's inbox status for triage later. */
export function QuickCapture({ project }: { project: string | null }) {
  const t = useTranslations("work.capture");
  const capture = useCaptureTask();
  const [title, setTitle] = useState("");
  const [captured, setCaptured] = useState<string | null>(null);

  function submit() {
    const trimmed = title.trim();
    if (trimmed === "" || capture.isPending) return;
    capture.mutate(
      { title: trimmed, project: project ?? undefined },
      {
        onSuccess: (result) => {
          setTitle("");
          setCaptured(t("captured", { key: result.key, status: result.status }));
        },
      },
    );
  }

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex gap-1.5">
        <Input
          aria-label={t("label")}
          className="min-w-0 flex-1"
          maxLength={WORK_LIMITS.titleMax}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t("placeholder")}
          size="lg"
          value={title}
        />
        <Button
          aria-label={t("submit")}
          disabled={title.trim() === "" || capture.isPending}
          size="lg"
          type="submit"
          variant="secondary"
        >
          <Plus aria-hidden />
          <span className="hidden sm:inline">{t("submit")}</span>
        </Button>
      </div>
      <p aria-live="polite" className="px-1 text-xs">
        {capture.isError ? (
          <span className="text-destructive">{capture.error.message}</span>
        ) : (
          <span className="text-muted-foreground">{captured}</span>
        )}
      </p>
    </form>
  );
}
