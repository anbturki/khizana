import { GYM_VIEW, type GymView } from "@/features/gym/params";
import { LibraryView } from "./library-view";
import { PlannerView } from "./planner-view";
import { TodayView } from "./today-view";
import { WeekView } from "./week-view";

export interface GymScreenProps {
  readonly base: string;
  readonly view: GymView;
}

export function GymScreen({ base, view }: GymScreenProps) {
  switch (view) {
    case GYM_VIEW.week:
      return <WeekView base={base} />;
    case GYM_VIEW.library:
      return <LibraryView />;
    case GYM_VIEW.planner:
      return <PlannerView base={base} />;
    case GYM_VIEW.today:
      return <TodayView base={base} />;
  }
}
