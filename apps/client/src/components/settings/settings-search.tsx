import { Search } from "lucide-react";
import { useTranslations } from "next-intl";

export function SettingsSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) {
  const t = useTranslations("settings");
  return (
    <label className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-1.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
      <Search aria-hidden className="size-[18px] shrink-0" />
      <input
        aria-label={t("searchLabel")}
        className="min-w-0 flex-1 bg-transparent text-foreground text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:appearance-none"
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("searchPlaceholder")}
        type="search"
        value={value}
      />
    </label>
  );
}
