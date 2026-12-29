import { LoaderCircle, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { KeyboardEvent } from "react";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { KeyHint } from "./key-hint";
import { SpotlightClose } from "./spotlight-close";

export interface SpotlightInputProps {
  readonly value: string;
  readonly listId: string;
  readonly activeId: string | undefined;
  readonly expanded: boolean;
  readonly searching: boolean;
  readonly onChange: (text: string) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

export function SpotlightInput({
  value,
  listId,
  activeId,
  expanded,
  searching,
  onChange,
  onKeyDown,
}: SpotlightInputProps) {
  const t = useTranslations("spotlight");
  const { workspace } = useWorkspace();
  return (
    <div className="flex items-center gap-2.5 border-divider border-b px-4 py-3 text-muted-foreground md:px-4 md:py-3">
      <Search aria-hidden className="size-[22px] shrink-0" />
      <input
        aria-activedescendant={activeId}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={expanded}
        aria-label={t("inputLabel", { workspace: workspace.name })}
        className="min-w-0 flex-1 bg-transparent text-foreground text-lg outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:appearance-none"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={t("placeholder")}
        role="combobox"
        type="search"
        value={value}
      />
      {searching ? (
        <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
      ) : null}
      <span className="hidden rounded-full bg-background px-2.5 py-1 font-semibold text-foreground/80 text-xs sm:inline">
        {t("scope", { workspace: workspace.name })}
      </span>
      <KeyHint className="hidden md:inline">{t("escKey")}</KeyHint>
      <SpotlightClose />
    </div>
  );
}
