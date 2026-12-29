import { useTranslations } from "next-intl";
import { keyedByTitle } from "@/features/home/widget-layout";

export interface ListShapeProps {
  readonly data: readonly { readonly title: string; readonly subtitle: string | null }[];
}

export function ListShape({ data }: ListShapeProps) {
  const t = useTranslations("home.widgets");
  if (data.length === 0) return <p className="text-muted-foreground text-sm">{t("nothingYet")}</p>;
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {keyedByTitle(data).map(({ key, item }) => (
        <li className="flex min-w-0 flex-col" key={key}>
          <span className="truncate font-medium">{item.title}</span>
          {item.subtitle === null ? null : (
            <span className="truncate text-muted-foreground text-xs">{item.subtitle}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
