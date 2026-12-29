import { WIDGET_SHAPE, type WidgetData } from "@khizana/shared/host";
import { ActionShape } from "./action-shape";
import { ChecklistShape } from "./checklist-shape";
import { ListShape } from "./list-shape";
import { StatShape } from "./stat-shape";

export interface ShapeViewProps {
  readonly result: WidgetData;
  readonly appHref: string;
}

/** The host's renderer for each declared shape; a new shape is a new file plus one case. */
export function ShapeView({ result, appHref }: ShapeViewProps) {
  switch (result.shape) {
    case WIDGET_SHAPE.stat:
      return <StatShape data={result.data} />;
    case WIDGET_SHAPE.list:
      return <ListShape data={result.data} />;
    case WIDGET_SHAPE.checklist:
      return <ChecklistShape data={result.data} />;
    case WIDGET_SHAPE.action:
      return <ActionShape data={result.data} href={appHref} />;
  }
}
