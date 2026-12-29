import { PAGE_EDIT_KINDS } from "../../modules/pages/application/page-markdown-use-cases";
import type { ExamplePage } from "./example-types";
import { fence } from "./markdown";

const WEEK_TASKS = `## Tasks

- [x] Book the dentist
- [x] Pay the electricity bill
- [x] Call mum on Sunday
- [ ] Finish the Portugal bookings
- [ ] Return the library books`;

const FRIDAY_REVIEW = `## Friday review

Good week. Three runs out of three, and the deep work blocks held on four mornings. The Portugal bookings slip to next week.`;

export const LIFE_PLANNING_PAGES: readonly ExamplePage[] = [
  {
    key: "health",
    title: "Health",
    body: () => `Running, sleep and check-ups.`,
  },
  {
    key: "running",
    title: "Running plan",
    parent: "health",
    body: () => `Goal: a 10 km race in March under 55 minutes.

## Weekly shape

- Tuesday: intervals, 6 x 800 m at 5:00 per km, 2 minutes easy between
- Thursday: easy 6 km, conversation pace
- Saturday: long run, adding 1 km every two weeks up to 14 km

## Rules

1. Never increase weekly distance by more than 10%.
2. Every fourth week is lighter.
3. Sore for more than three days means a rest week.`,
  },
  {
    key: "planning",
    title: "Planning",
    body: () => `Goals for the year, and the weekly pages that turn them into days.`,
  },
  {
    key: "weekly",
    title: "Weekly planning",
    parent: "planning",
    body: () => `One page per week, written on Sunday evening, reviewed on Friday.`,
  },
  {
    key: "week-46",
    title: "Week 46",
    parent: "weekly",
    body: (mention) => `> [!NOTE] Theme of the week: fewer meetings, more finishing.

## Focus

1. Ship the outline for the pages redesign.
2. Three runs, following the ${mention("running")}.
3. Cook at home at least four nights; ${mention("shakshuka")} on Wednesday.

## Tasks

- [ ] Book the dentist
- [ ] Pay the electricity bill
- [ ] Call mum on Sunday
- [ ] Finish the Portugal bookings
- [ ] Return the library books

## Time blocks

${fence(
  "text",
  `Mon-Thu 08:00-09:30  deep work (no messages)
Mon-Thu 10:00-11:30  deep work
Tue, Thu  18:30      run
Wed       19:00      cook
Fri       16:00      weekly review`,
)}

## Quote for the week

> We are what we repeatedly do.

From ${mention("book-habits")}: make the run obvious, shoes by the door.`,
    revisions: [
      [{ kind: PAGE_EDIT_KINDS.replaceSection, section: "Tasks", markdown: WEEK_TASKS }],
      [{ kind: PAGE_EDIT_KINDS.append, markdown: FRIDAY_REVIEW }],
    ],
  },
  {
    key: "reviews",
    title: "2026 reviews",
    parent: "weekly",
    body: (mention) => `Quarterly look back. What worked, what did not, what changes.

## Q1

- Worked: morning deep work blocks.
- Did not: evening reading; too tired.
- Change: read at lunch instead.

## Q2

- Worked: running three times a week.
- Did not: weekly planning slipped in May.
- Change: a recurring Sunday reminder.

## Q3

- Worked: cooking at home, eating out once a week.
- Did not: too many side projects at once.
- Change: one side project at a time.

## Q4 so far

The weekly pages are back on track; ${mention("week-46")} is the best one yet.`,
  },
  {
    key: "goals",
    title: "Yearly goals 2026",
    parent: "planning",
    body: (mention) => `## Health

- Run a 10 km race under 55 minutes. Plan: ${mention("running")}.
- Sleep seven hours on weeknights.

## Learning

- Read 18 books. Progress in the ${mention("reading-list")}.
- Finish the Portuguese course, level A2.

## Travel

- ${mention("portugal")}, booked by spring.

## Work

- Protect two deep work blocks a day, the way ${mention("book-deep-work")} suggests.`,
  },
  {
    key: "journal",
    title: "Journal",
    body: () => `A few lines most evenings. No rules about length.`,
  },
  {
    key: "journal-entry",
    title: "2026-11-11",
    parent: "journal",
    body: () => `Quiet day. Long run in the morning, 12 km, the furthest since the summer, and the last two kilometres felt easy for once.

Afternoon was meetings, but the design review went well and the outline finally feels right.

Cooked lentil soup and froze half of it. Read for 20 minutes before bed.

Grateful for: the cool weather, a good review, soup for next week.`,
  },
  {
    key: "ideas",
    title: "Ideas inbox",
  },
];
