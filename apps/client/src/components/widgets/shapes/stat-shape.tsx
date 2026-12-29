import { useFormatter } from "next-intl";
import { StatFigure } from "@/components/home/stat-figure";

export interface StatShapeProps {
  readonly data: { readonly value: number; readonly caption: string | null };
}

export function StatShape({ data }: StatShapeProps) {
  const format = useFormatter();
  return (
    <div className="flex flex-col gap-1">
      <StatFigure>{format.number(data.value)}</StatFigure>
      {data.caption === null ? null : (
        <p className="text-muted-foreground text-sm">{data.caption}</p>
      )}
    </div>
  );
}
