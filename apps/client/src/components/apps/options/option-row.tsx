import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import type { AppOption } from "@/features/apps/app-options";
import { isDestructive, OPTION_ICONS, optionCopyKeys } from "./option-copy";

export interface OptionRowProps {
  readonly option: AppOption;
  readonly appName: string;
  readonly canManage: boolean;
}

/** An option's icon, title and the sentence that says what it does, or why it cannot. */
export function OptionRow({ option, appName, canManage }: OptionRowProps) {
  const t = useTranslations("appOptions");
  const Icon = OPTION_ICONS[option.id];
  const copy = optionCopyKeys(option, canManage);
  const tone = isDestructive(option.id) ? "text-destructive" : "";
  return (
    <>
      <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", tone)} />
      <span className="flex min-w-0 flex-col gap-0.5 text-start">
        <span className={cn("font-semibold text-sm md:text-sm", tone)}>{t(copy.title)}</span>
        <span className="text-muted-foreground text-xs">{t(copy.detail, { name: appName })}</span>
      </span>
    </>
  );
}
