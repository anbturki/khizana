<!-- Made by `bun run settings:generate` from packages/settings/src/catalog.ts. -->

# Settings

Change a value in `~/.khizana/settings.env`, then run `npx khizana start`. `npx khizana setup` asks for the common ones. A blank value means the default, and a wrong one stops the start with its name.

## General

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `WEB_APP_URL` | `http://localhost:3960` | no | The address people open. Links in email, sign-in and the agent endpoint (/mcp) are built from it. Set by the installer. |
| `TRUSTED_ORIGINS` |  | no | More addresses the app may be opened from, comma separated. WEB_APP_URL is always trusted. |
| `TRUSTED_PROXIES` |  | no | Addresses of your own proxies, as IP addresses or ranges, comma separated. Needed only when a request passes through more than one, so that each visitor gets their own sign-in limit. |
| `LOG_LEVEL` | `info` | no | How much the API writes to its log. One of: `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. |
| `PORT` | `3961` | no | The port the API listens on. The web app has its own. Set by the installer. |
| `API_INTERNAL_URL` | `http://localhost:3961` | no | Where the web server reaches the API. Never shown to anyone. Set by the installer. |

## Sign-in and sign-up

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `OWNER_EMAIL` |  | when `SIGN_UP_POLICY` is `owner` | The person this Khizana belongs to. They can always create their account. |
| `SIGN_UP_POLICY` | `owner` | no | Who may create an account: owner (only OWNER_EMAIL), allowed (also the two lists below) or open (anyone who can reach the page). People with a pending workspace invitation can always join. One of: `owner`, `allowed`, `open`. |
| `SIGN_UP_ALLOWED_EMAILS` |  | no | Email addresses that may create an account when SIGN_UP_POLICY is allowed. |
| `SIGN_UP_ALLOWED_DOMAINS` |  | no | Email domains that may create an account when SIGN_UP_POLICY is allowed. Subdomains are not included. |
| `AUTH_METHODS` |  | no | The ways to sign in, comma separated. Blank turns on Google (once its client is set), a code by email and a link by email. One of: `google`, `email_otp`, `magic_link`. |
| `SESSION_DAYS` | `7` | no | Days a person stays signed in without opening the app. |
| `GOOGLE_CLIENT_ID` |  | no | Google sign-in client id. Its redirect address is WEB_APP_URL followed by /auth/callback/google. Blank leaves Google sign-in off. |
| `GOOGLE_CLIENT_SECRET` |  | no | Google sign-in client secret, paired with GOOGLE_CLIENT_ID. Secret. |

## Email

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `EMAIL_PROVIDER` | `logging` | no | How email is sent: logging (nothing is sent; sign in with a link from `khizana sign-in-link`), smtp (any mail server or email service), or mailpit (a local inbox for development). One of: `logging`, `smtp`, `mailpit`. |
| `EMAIL_FROM_ADDRESS` |  | no | The address email is sent from. Needed by every provider except logging. |
| `EMAIL_FROM_NAME` | `Khizana` | no | The name shown beside the sender address. |
| `SMTP_HOST` |  | when `EMAIL_PROVIDER` is `smtp` | Your mail server's host name. |
| `SMTP_PORT` | `587` | no | Your mail server's port: usually 587 for starttls and 465 for tls. |
| `SMTP_SECURITY` | `starttls` | no | starttls (refuses a server without encryption), tls (encrypted from the first byte), or none (only for a server on your own network). One of: `starttls`, `tls`, `none`. |
| `SMTP_USER` |  | no | The mail server's user name. Blank sends without signing in. |
| `SMTP_PASSWORD` |  | no | The mail server's password. Secret. |
| `MAILPIT_URL` | `http://localhost:8025` | no | Mailpit's address, for the mailpit provider. |
| `EMAIL_APP_DAILY_BUDGET` | `200` | no | Most recipients per day for all mini-app mail together. Sign-in mail is not counted. |

## File storage

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `STORAGE_PROVIDER` | `local` | no | Where uploaded files are kept: local (a folder on this machine) or s3 (any S3-compatible service). One of: `local`, `s3`. |
| `STORAGE_DIR` | `./data/files` | no | The folder for uploaded files when STORAGE_PROVIDER is local. Set by the installer. |
| `S3_ENDPOINT` |  | when `STORAGE_PROVIDER` is `s3` | The S3 service's address, such as https://s3.us-east-1.amazonaws.com or https://<account>.r2.cloudflarestorage.com. |
| `S3_BUCKET` |  | when `STORAGE_PROVIDER` is `s3` | A bucket that already exists. |
| `S3_REGION` | `auto` | no | The bucket's region. Cloudflare R2 uses auto. |
| `S3_ACCESS_KEY_ID` |  | when `STORAGE_PROVIDER` is `s3` | An access key that can read, write and delete objects in the bucket. |
| `S3_SECRET_ACCESS_KEY` |  | when `STORAGE_PROVIDER` is `s3` | The access key's secret. Secret. |
| `FILE_MAX_MB` | `25` | no | The largest file a person can upload, in megabytes, up to 100. |
| `WORKSPACE_STORAGE_MB` | `1024` | no | How much each workspace can keep in files, in megabytes. |

## Mini-apps

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `HOST_MINI_APPS` | `work,gym,client-call-practice` | no | The mini-apps people can add, comma separated. Pages is always there. Leave mailbox out on a normal install: it cannot receive mail without a separate Cloudflare Workers deployment, which has no instructions yet. One of: `work`, `gym`, `mailbox`, `client-call-practice`. |

## Notifications

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `TELEGRAM_BOT_TOKEN` |  | no | A bot token from @BotFather, for reminders and commands in Telegram. Blank leaves Telegram off. Secret. |
| `TELEGRAM_BOT_USERNAME` |  | no | The bot's user name, used in the link people open to connect their chat. |
| `TELEGRAM_WEBHOOK_SECRET` |  | made by setup | Sent by Telegram with every message, so nobody else can post commands. Commands need this and an https address. Secret. |
| `VAPID_PUBLIC_KEY` |  | no | Public half of the browser push key. Push is off until all three VAPID settings are set. |
| `VAPID_PRIVATE_JWK` |  | no | Private half of the browser push key, as a JSON Web Key. A new pair ends every push subscription. Secret. |
| `VAPID_SUBJECT` |  | no | How push services can reach you: a mailto: or https: address. |

## Answer check with Claude

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `ANTHROPIC_API_KEY` |  | no | A Claude API key from platform.claude.com, for checking practice answers. Blank leaves the check off. Secret. |
| `AI_JUDGE_ANTHROPIC_MODEL` | `claude-opus-5-5` | no | The Claude model that checks answers. The spending caps are counted at this model's own price. One of: `claude-opus-5-6`, `claude-opus-5-5`, `claude-sonnet-5-6`, `claude-sonnet-5-5`, `claude-haiku-5-5`. |
| `AI_JUDGE_DAILY_SPEND_CAP_MICRO_USD` | `1000000` | no | Most one person can spend per day, in millionths of a US dollar. |
| `AI_JUDGE_GLOBAL_DAILY_SPEND_CAP_MICRO_USD` | `20000000` | no | Most everyone together can spend per day, in millionths of a US dollar. |

## Mail domains for the Mailbox app

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `EMAIL_DOMAINS` |  | no | Mail domains the Mailbox app may use, each for one workspace: [{"name":"mail.example.com","workspaceId":"<id>"}]. Receiving mail needs the Cloudflare Workers deployment. |
| `MAIL_PROVISIONER_KIND` |  | no | Lets the Mailbox app set up mail domains in your DNS by itself. Blank leaves that off. One of: `cloudflare`. |
| `CLOUDFLARE_MAIL_API_TOKEN` |  | when `MAIL_PROVISIONER_KIND` is `cloudflare` | A Cloudflare token that can edit DNS and Email Routing rules in one zone. Secret. |
| `CLOUDFLARE_MAIL_ZONE_ID` |  | when `MAIL_PROVISIONER_KIND` is `cloudflare` | The id of that Cloudflare zone. |
| `MAIL_INBOUND_WORKER_NAME` |  | when `MAIL_PROVISIONER_KIND` is `cloudflare` | The Cloudflare Worker that receives the mail. |
| `MAIL_RESERVED_DOMAINS` |  | no | Domains, with everything under them, that the Mailbox app must never touch. |

## Backups

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `BACKUP_TARGETS` |  | no | Where a daily export of each workspace goes: s3 (any S3-compatible bucket). Blank makes none. Khizana never deletes an export, so give the bucket a rule that expires old ones. An export holds uploaded files and what each mini-app exports, not accounts or history, and is read back app by app with Import. For a full copy use `khizana backup`. One of: `s3`. |
| `BACKUP_CRON` | `0 3 * * *` | no | When copies are made, as a cron line in UTC. |
| `BACKUP_S3_ENDPOINT` |  | no | The S3 service's address for copies. Use another bucket than the one for files. |
| `BACKUP_S3_BUCKET` |  | no | The bucket for copies. |
| `BACKUP_S3_REGION` | `auto` | no | The bucket's region. |
| `BACKUP_S3_ACCESS_KEY_ID` |  | no | An access key for that bucket. |
| `BACKUP_S3_SECRET_ACCESS_KEY` |  | no | The access key's secret. Secret. |

## Keys

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `BETTER_AUTH_SECRET` |  | made by setup | Signs sessions. Changing it signs everyone out. Secret. |
| `PAGE_CURSOR_KEY` |  | made by setup | Protects the position in long lists. Changing it sends open lists back to their start. Secret. |
| `AUDIT_CURSOR_KEY` |  | made by setup | The same, for the activity log. Secret. |
| `NOTIFY_UNSUBSCRIBE_KEY` |  | made by setup | Signs the unsubscribe link in emails. Changing it breaks links already sent. Secret. |

## Database

| Setting | Default | Needed | What it does |
|---|---|---|---|
| `DATABASE_URL` |  | yes | Postgres, as the role the app uses. That role cannot change tables. Secret. Set by the installer. |
| `DATABASE_MIGRATION_URL` |  | no | Postgres, as the owner of the tables. Used only to install and upgrade. Secret. Set by the installer. |
| `DATABASE_APP_ROLE_PASSWORD` |  | made by setup | The password of the app's role, khizana_app. Secret. |
