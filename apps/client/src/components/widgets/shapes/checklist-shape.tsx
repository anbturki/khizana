import { Check, Circle } from "lucide-react";
import { useTranslations } from "next-intl";
import { keyedByTitle } from "@/features/home/widget-layout";

export interface ChecklistShapeProps {
  readonly data: readonly { readonly title: string; readonly done: boolean }[];
}

/** Read-only: ticking an item happens in the app, which owns the write. */
export function ChecklistShape({ data }: ChecklistShapeProps) {
  const t = useTranslations("home.widgets");
  if (data.length === 0) return <p className="text-muted-foreground text-sm">{t("nothingYet")}</p>;
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {keyedByTitle(data).map(({ key, item }) => {
        const Icon = item.done ? Check : Circle;
        return (
          <li className="flex min-w-0 items-center gap-2" key={key}>
            <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span
              className={item.done ? "truncate text-muted-foreground line-through" : "truncate"}
            >
              {item.title}
            </span>
            <span className="sr-only">{item.done ? t("done") : t("notDone")}</span>
          </li>
        );
      })}
    </ul>
  );
}
