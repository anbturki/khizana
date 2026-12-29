import { Search } from "lucide-react";
import { useTranslations } from "next-intl";

export interface SearchAppsFieldProps {
  readonly value: string;
  readonly onChange: (text: string) => void;
}

export function SearchAppsField({ value, onChange }: SearchAppsFieldProps) {
  const t = useTranslations("addApps");
  return (
    <label className="flex min-w-0 flex-[1_1_17.5rem] items-center gap-2.5 rounded-[0.875rem] bg-background px-4 py-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
      <Search aria-hidden className="size-[18px] shrink-0" />
      <input
        aria-label={t("searchLabel")}
        className="min-w-0 flex-1 bg-transparent text-foreground text-sm outline-none placeholder:text-muted-foreground"
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("searchLabel")}
        type="search"
        value={value}
      />
    </label>
  );
}
