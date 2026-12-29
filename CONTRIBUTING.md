# Contributing

Open an issue before a large change.

## Run a clone

You need [Bun](https://bun.sh) 1.4.2, Node.js 24 and Docker.

```sh
bun install
bun run dev:setup
bun run dev
```

`dev:setup` writes `.env` with new keys, starts Postgres and [Mailpit](https://mailpit.axllent.org), and prepares the database. The web app is on port 3960, and mail arrives at http://localhost:3967.

## Before a pull request

```sh
bun run lint
bun run typecheck
bun run test
bun run build
```

`bun run test:e2e` packs the installer, installs it into an empty folder and uses the app in Chrome. Run it when you change the installer or the images.

## Files a command makes

| File | Command |
|---|---|
| `docs/settings.md`, `.env.example` | `bun run settings:generate`, after a change in `packages/settings` |
| `packages/db/drizzle` | `bun run --filter @khizana/db db:generate`, after a change in `packages/db/src/schemas` |
| `THIRD_PARTY_NOTICES.md` | `bun run notices`, after a dependency change |
| `apps/client/public/icons` | `bun run --filter @khizana/client icons` |
| The version in `packages/cli/package.json` | `npm version <version> --no-git-tag-version` in that folder |
