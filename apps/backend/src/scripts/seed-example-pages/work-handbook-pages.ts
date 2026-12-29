import type { ExamplePage } from "./example-types";
import { code, fence } from "./markdown";

export const WORK_HANDBOOK_PAGES: readonly ExamplePage[] = [
  {
    key: "handbook",
    title: "Engineering handbook",
    body: () =>
      `How the team builds, ships and runs software. Short pages, kept current; if something here is wrong, fix it in place.`,
  },
  {
    key: "glossary",
    title: "Glossary",
    parent: "handbook",
    body: () => `Terms we use every day, in alphabetical order.

## Adapter

The code that connects a port to one concrete technology, for example a Postgres store or an S3 bucket.

## Backlink

A link shown on page B because page A mentions B. Backlinks are derived; nobody edits them by hand.

## Green gate

Typecheck, lint, format and tests, all passing. Nothing merges unless the gate is green.

## Idempotent

Safe to run twice. A second run changes nothing and reports that it changed nothing.

## Port

An interface the application owns, describing what it needs from the outside world.

## Runbook

A step-by-step page for an operational task, written so someone tired at 3am can follow it.

## Tenancy

Every row belongs to one workspace, and every read checks the caller is a member of it.`,
  },
  {
    key: "runbook",
    title: "Release runbook",
    parent: "handbook",
    body: () => `Follow this top to bottom for every production release. Tick each step as you go.

> [!NOTE] Releases happen Tuesday to Thursday before 15:00. Never on a Friday.

## Before

- [ ] The release branch is green on CI
- [ ] Changelog entry written and reviewed
- [ ] Migrations reviewed by a second engineer
- [ ] On-call engineer knows a release is coming

## Release

1. Tag the release.
2. Run the migrations.
3. Deploy the API, then the web app.

${fence(
  "bash",
  `git tag -a v1.42.0 -m "Release 1.42.0"
git push origin v1.42.0
bun run db:migrate
bun run deploy`,
)}

## After

- [ ] Error rate flat for 15 minutes
- [ ] Smoke test: sign in, open a page, edit it, search for it
- [ ] Post the release note in the team channel

## Rolling back

Redeploy the previous tag. Migrations are additive, so the old code runs on the new schema. If a migration itself is the problem, page the data owner before touching the database.`,
  },
  {
    key: "oncall-faq",
    title: "On-call FAQ",
    parent: "handbook",
    body: (mention) => `## How long is a rotation?

One week, Monday 10:00 to Monday 10:00. Hand over in person or on a call, never only in chat.

## What counts as an incident?

Anything a customer notices: errors, slowness over two seconds, missing data. When unsure, call it an incident; downgrading is cheap.

## I got paged. What first?

Acknowledge the page within five minutes, open the incident channel, then look at the dashboards. Write what you see in the channel as you go.

## Can I roll back without asking?

Yes. Follow the rollback section of the ${mention("runbook")}. Rolling back is always allowed; rolling forward with a hotfix needs a second pair of eyes.

## Who do I escalate to?

The engineering manager on the escalation list, then the CTO. Escalating early is never wrong.

## Do I get time back?

Yes: a day off after any week with a night page.`,
  },
  {
    key: "design-doc-guide",
    title: "Writing a design doc",
    parent: "handbook",
    body: (
      mention,
    ) => `A design doc is how we think in writing before we commit to code. This guide explains when to write one and what goes in it. Unfamiliar words are in the ${mention("glossary")}.

## When to write one

Write a design doc when a change takes more than a week, touches more than one team, or is hard to undo. Skip it for bug fixes and small features.

## Who reads it

Write for an engineer on another team who has ten minutes. They know the stack; they do not know your problem.

## Context and scope

Two or three paragraphs: what exists today, what is wrong with it, and what is out of scope. Out of scope is as important as in scope.

## Goals and non-goals

A short list of each. A non-goal is something a reasonable reader might expect you to do, that you have decided not to.

## The design

Start with a diagram or a short walkthrough of one request end to end. Then describe each new piece: its job, its interface, and the data it owns.

## Alternatives considered

At least two. For each, say why it lost. "We did not think of it" is not an alternative.

## Data and migrations

Every new table, column and index, and how existing rows get there. Say whether the migration is reversible.

## Security and privacy

Who can read and write the new data, how tenancy is enforced, and what is logged. Never log personal data.

## Rollout

Feature flag, order of deploys, how to roll back, and what you will watch for the first day.

## Open questions

List them with an owner each. A doc with no open questions has usually not been reviewed yet.

## Review

Share the doc in the design channel, name two reviewers, and give them three working days. Record the outcome in the doc itself, for example with ${code("Status: accepted")} at the top.`,
  },
];
