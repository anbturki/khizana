import { useTranslations } from "next-intl";
import { KeyHint } from "./key-hint";

export function SpotlightFooter({ count }: { count: number }) {
  const t = useTranslations("spotlight");
  return (
    <div className="hidden flex-wrap items-center gap-4.5 border-divider border-t px-5.5 py-3 text-muted-foreground text-xs md:flex">
      <span className="flex items-center gap-1.5">
        <KeyHint>{t("upKey")}</KeyHint>
        <KeyHint>{t("downKey")}</KeyHint>
        {t("hintMove")}
      </span>
      <span className="flex items-center gap-1.5">
        <KeyHint>{t("enterKey")}</KeyHint>
        {t("hintOpen")}
      </span>
      <span className="flex items-center gap-1.5">
        <KeyHint>{t("escKey")}</KeyHint>
        {t("hintClose")}
      </span>
      <span aria-live="polite" className="ms-auto">
        {t("count", { count })}
      </span>
    </div>
  );
}
