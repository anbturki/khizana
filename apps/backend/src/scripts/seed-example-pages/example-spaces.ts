import { ANALYTICS_DASHBOARD } from "./canvases/analytics-dashboard";
import { BRAND_GUIDE } from "./canvases/brand-guide";
import { BUILD_OR_BUY } from "./canvases/build-or-buy";
import { FINANCE_DASHBOARD } from "./canvases/finance-dashboard";
import { HABIT_TRACKER } from "./canvases/habit-tracker";
import { LAUNCH_SITE } from "./canvases/launch-site";
import { MENU_POSTER } from "./canvases/menu-poster";
import { NEWSLETTER } from "./canvases/newsletter";
import { ONBOARDING_FLOW } from "./canvases/onboarding-flow";
import { PAGES_MOCKUPS } from "./canvases/pages-mockups";
import { PERSONAL_SITE } from "./canvases/personal-site";
import { RECIPE_APP } from "./canvases/recipe-app";
import { RELEASE_FLOW } from "./canvases/release-flow";
import { SIGNUP_FLOW } from "./canvases/signup-flow";
import { SYSTEM_ARCHITECTURE } from "./canvases/system-architecture";
import { TEAM_STRUCTURE } from "./canvases/team-structure";
import { WEEKLY_CYCLE } from "./canvases/weekly-cycle";
import type { ExampleSpace } from "./example-types";
import { LIFE_HOME_PAGES } from "./life-home-pages";
import { LIFE_PLANNING_PAGES } from "./life-planning-pages";
import { READING_DOC_PAGES } from "./reading-pages";
import { WORK_HANDBOOK_PAGES } from "./work-handbook-pages";
import { WORK_PROJECT_PAGES } from "./work-project-pages";

/** In creation order: Life mentions pages in Reading, so Reading comes first. */
export const EXAMPLE_SPACES: readonly ExampleSpace[] = [
  {
    name: "Reading",
    icon: "📚",
    accent: "indigo",
    pages: { doc: READING_DOC_PAGES, canvas: [NEWSLETTER, PERSONAL_SITE] },
  },
  {
    name: "Work",
    icon: "💼",
    accent: "slate",
    pages: {
      doc: [...WORK_HANDBOOK_PAGES, ...WORK_PROJECT_PAGES],
      canvas: [
        LAUNCH_SITE,
        ANALYTICS_DASHBOARD,
        ONBOARDING_FLOW,
        BRAND_GUIDE,
        PAGES_MOCKUPS,
        RELEASE_FLOW,
        SYSTEM_ARCHITECTURE,
        SIGNUP_FLOW,
        BUILD_OR_BUY,
        TEAM_STRUCTURE,
      ],
    },
  },
  {
    name: "Life",
    icon: "🌿",
    accent: "teal",
    pages: {
      doc: [...LIFE_HOME_PAGES, ...LIFE_PLANNING_PAGES],
      canvas: [FINANCE_DASHBOARD, HABIT_TRACKER, RECIPE_APP, MENU_POSTER, WEEKLY_CYCLE],
    },
  },
];
