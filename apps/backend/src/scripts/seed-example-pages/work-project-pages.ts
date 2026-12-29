import type { ExamplePage } from "./example-types";

export const WORK_PROJECT_PAGES: readonly ExamplePage[] = [
  {
    key: "projects",
    title: "Projects",
    body: () =>
      `Active projects, one page each, with their meeting notes and decisions underneath.`,
  },
  {
    key: "pages-redesign",
    title: "Pages redesign",
    parent: "projects",
    body: (mention) => `## Problem

Pages are hard to read once they grow past a screen. There is no outline, no way to see what links here, and editing is always on, so reading a page feels like editing it.

## Goals

- A read mode by default, with edit one click away.
- An outline of headings beside long pages.
- Backlinks at the bottom of every page.
- A full-width option for wide content.

## Non-goals

- Real-time collaborative editing.
- Comments.

## Approach

Build the shell first (read and edit modes, outline, backlinks), then iterate on typography. Terms are defined in the ${mention("glossary")}.

## Timeline

- Week 1: read and edit modes
- Week 2: outline and backlinks
- Week 3: polish, full width, accessibility pass

## Team

- Product: Maya
- Design: Omar
- Engineering: Lina, Karim`,
  },
  {
    key: "meeting-notes",
    title: "Meeting notes",
    parent: "pages-redesign",
    body: () => `Notes from every meeting on this project, newest last.`,
  },
  {
    key: "decision-log",
    title: "Decision log",
    parent: "pages-redesign",
    body: (
      mention,
    ) => `Decisions for ${mention("pages-redesign")}. Each entry: date, decision, why, and who decided.

## 2026-11-03: Read mode is the default

Most visits are to read, not to write. Opening in edit mode made accidental edits common. Decided by Maya and Omar.

## 2026-11-05: Outline shows headings up to level 3

Deeper levels made the outline as long as the page. Decided by Omar.

## 2026-11-10: Backlinks are a panel, not a sidebar

A sidebar competes with the outline on narrow screens. Decided in the design review.

## 2026-11-11: No comments in this project

Comments need notifications and permissions work that would double the scope. Revisit in Q1.`,
  },
  {
    key: "kickoff",
    title: "2026-11-03 Kickoff",
    parent: "meeting-notes",
    body: (mention) => `**Attendees:** Maya, Omar, Lina, Karim

## Agenda

1. Why redesign pages now
2. Scope for the first three weeks
3. Risks

## Notes

- Support tickets about "I edited this by accident" doubled since September.
- Lina showed a prototype of read mode; everyone liked the calmer typography.
- Karim raised that backlinks need the link index to be reliable first.

## Decisions

- Read mode by default. Logged in the ${mention("decision-log")}.
- Ship behind a flag for the team first.

## Action items

- [x] Maya: write the brief
- [x] Omar: first mockups of read mode
- [ ] Karim: check the link index covers mentions in nested lists
- [ ] Lina: estimate the outline work`,
  },
  {
    key: "design-review",
    title: "2026-11-10 Design review",
    parent: "meeting-notes",
    body: (mention) => `Follow-up to the ${mention("kickoff")}.

## Agenda

1. Review mockups for read mode and outline
2. Where backlinks live

## Decisions

- Backlinks are a panel at the end of the page, see the ${mention("decision-log")}.
- Full width is a per-page toggle, remembered per member.

## Action items

- [ ] Omar: final spacing for headings in read mode
- [ ] Lina: outline highlights the section in view
- [ ] Karim: empty state for pages with no backlinks
- [x] Maya: share the review notes with support`,
  },
  {
    key: "hiring",
    title: "Q4 hiring plan",
    parent: "projects",
    body: () => `Two engineers and one designer by the end of January.

## Senior backend engineer

- [x] Job description approved
- [x] Posted on the careers page
- [x] 14 applications screened
- [x] 5 first interviews
- [ ] 2 system design interviews
- [ ] References
- [ ] Offer

## Frontend engineer

- [x] Job description approved
- [x] Posted on the careers page
- [ ] Screen applications
- [ ] Take-home exercise reviewed by two people
- [ ] Final interviews

## Product designer

- [x] Agree the portfolio review format
- [ ] Job description
- [ ] Post the role
- [ ] Ask the design community for referrals

## Interview panel prep

- [x] Update the interview scorecards
- [x] Shadowing slots for new interviewers
- [ ] Calibration session after the first five candidates`,
  },
  {
    key: "team-directory",
    title: "Team directory",
    body: () => `Who does what, and where to find them. Sorted by team.

## Engineering

- **Lina Haddad**: Frontend lead, Amman, UTC+3, pages and editor
- **Karim Nasser**: Backend, Cairo, UTC+2, search and links
- **Yusuf Demir**: Backend, Istanbul, UTC+3, auth and billing
- **Priya Raman**: Platform, Bangalore, UTC+5:30, infrastructure and CI
- **Tom Becker**: Mobile, Berlin, UTC+1, iOS and Android
- **Sofia Costa**: Frontend, Lisbon, UTC+0, design system

## Product and design

- **Maya Saleh**: Product, Dubai, UTC+4, pages and spaces
- **Omar Farouk**: Design, Amman, UTC+3, editor and reading
- **Hana Kim**: Research, Seoul, UTC+9, interviews and testing

## Operations

- **Daniel Ortiz**: Support lead, Madrid, UTC+1
- **Aisha Bello**: Finance, Lagos, UTC+1
- **Leo Martin**: People, Paris, UTC+1, hiring and onboarding`,
  },
  {
    key: "scratch",
    title: "Scratch",
  },
  {
    key: "old-sprint",
    title: "Sprint 41 board",
    archived: true,
    body: () => `Replaced by the project pages.

- [x] Fix search ranking for short titles
- [x] Upgrade the editor
- [ ] Export pages as PDF`,
  },
];
