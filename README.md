<p align="center"><img src="apps/client/public/icons/icon.svg" width="72" height="72" alt=""></p>

# Khizana

Your own home for pages, work, gym and practice. You use it in the browser, and your AI agents use the same data over [MCP](https://modelcontextprotocol.io).

> Alpha. Back up what you cannot lose, and expect changes between versions.

## Install

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose 2.30 or newer, and Node.js 20.12 or newer.

```sh
npx khizana setup
```

Setup asks a few questions, tries every credential you give it, starts Khizana on `http://localhost:3960` and prints a link that signs you in. No account with any service is needed.

| Command | What it does |
|---|---|
| `npx khizana setup` | Set up, or change something later |
| `npx khizana start`, `stop`, `status`, `logs` | Run it |
| `npx khizana sign-in-link` | Print a one-time sign-in link |
| `npx khizana upgrade` | Move to a new version, after a database backup |
| `npx khizana backup` | Copy the database, the files and the keys that open them into a folder |
| `npx khizana restore <folder>` | Replace everything here with a backup |
| `npx khizana uninstall` | Remove it and keep the data; add `--delete-data` to delete that too, with the backups in the settings folder |

Without a terminal, give the answers as options and the secrets as variables:

```sh
KHIZANA_SMTP_PASSWORD=... npx khizana setup --yes \
  --owner-email you@example.com --url https://home.example.com \
  --set EMAIL_PROVIDER=smtp --set SMTP_HOST=smtp.example.com \
  --set SMTP_USER=you --set EMAIL_FROM_ADDRESS=home@example.com
```

## What is inside

| Part | What it is for |
|---|---|
| Pages | Notes, documents and canvases in spaces, with files and links |
| Work | Projects, tasks and milestones, for you and your agents |
| Gym | A training week, today's workout and your sets |
| Client call practice | Short spoken replies, built up and tested from memory |
| Mailbox | An address for each agent. Off, and not offered by setup: a normal install cannot receive mail. That needs a separate deployment on Cloudflare Workers, which has no instructions yet |

## Connect an agent

Open Settings, then Connected agents, and create a key. For Claude Code:

```sh
claude mcp add --transport http khizana http://localhost:3960/mcp --header "Authorization: Bearer <key>"
```

## Settings and data

- Settings are in `~/.khizana/settings.env`. [Every setting](docs/settings.md) has a default or a clear reason to be there.
- The database and the files are in two Docker volumes on your computer. Files can go to any S3-compatible bucket instead.
- Khizana listens on `127.0.0.1` only. To reach it from elsewhere, put an HTTPS proxy in front and give its address with `--url`. The proxy must send the visitor's address in `X-Forwarded-For`; with several proxies, set `TRUSTED_PROXIES`.
- Only you can create an account, unless you choose otherwise.

## Back up and restore

```sh
npx khizana backup --out /path/to/another/disk --keep 7
npx khizana restore /path/to/another/disk/khizana-<time>
```

- A backup holds all data and the keys that open it, so keep it private. Run it every day from your computer's scheduler, such as cron.
- To move to another computer, run `setup` there, then `restore`. The other computer keeps its own address, email and storage settings.
- Restore first makes a backup of what it replaces.
- With files in an S3 bucket, the backup leaves them in the bucket. Back that up at its provider.
- `BACKUP_TARGETS` is something else: a daily export of each workspace to an S3-compatible bucket, read back app by app with Import. `restore` does not read it.

## Build it from source

```sh
git clone https://github.com/anbturki/khizana && cd khizana
npx khizana setup --build .
```

To work on the code, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[Apache-2.0](LICENSE). Material by others is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
