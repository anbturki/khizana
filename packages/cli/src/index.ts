import { parseArgs } from "node:util";
import * as clack from "@clack/prompts";
import { backup, restore } from "./commands/backup";
import { logs, printSignInLink, start, status, stop, upgrade } from "./commands/service";
import { setup } from "./commands/setup";
import { uninstall } from "./commands/uninstall";
import { Cancelled, CliError } from "./errors";
import { defaultDirectory } from "./home";
import { version } from "./version";

const FAILED = 1;
const LEFT = 130;

const HELP = `Khizana ${version}: your own home for pages, work, gym and practice, for you and your agents.

Usage: npx khizana <command> [options]

Commands
  setup           Set up and start Khizana. Run it again to change something.
  start           Start it, or apply a change made in settings.env
  stop            Stop it and keep all data
  status          Show the address and whether every part is running
  logs            Show recent log lines
  sign-in-link    Print a one-time sign-in link
  upgrade         Move to this version, after a database backup
  backup          Copy the database, the files and their keys into a folder
  restore         Replace everything here with a backup: khizana restore <folder>
  uninstall       Remove it and keep the data

Options for every command
  --dir <folder>            Where settings are kept (default ~/.khizana, or KHIZANA_HOME)
  --help, --version

setup
  --owner-email <address>   Who it belongs to
  --port <number>           Port on this computer (default 3960)
  --url <address>           The address people open (default http://localhost:<port>)
  --set <NAME=value>        Any other setting that is not a secret; can be repeated
  --build <folder>          Build from a copy of the source instead of downloading
  --push                    Turn on browser notifications; the keys are made for you
  --yes                     Ask nothing: use the options, the saved settings and the defaults
  --skip-checks             With --yes, do not try the credentials
  A secret is given as a variable: KHIZANA_SMTP_PASSWORD=... npx khizana setup --yes

sign-in-link
  --email <address>         Whose link (default: the owner)

upgrade
  --build <folder>          Build from a copy of the source instead of downloading

backup
  --out <folder>            Put it here instead of <settings folder>/backups
  --keep <number>           Then delete this Khizana's older backups there, keeping this many

restore
  --yes                     Do not ask

uninstall
  --delete-data             Also delete the database, the files and the settings
  --yes                     Do not ask
`;

const OPTIONS = {
  dir: { type: "string" },
  help: { type: "boolean", short: "h", default: false },
  version: { type: "boolean", short: "v", default: false },
  "owner-email": { type: "string" },
  port: { type: "string" },
  url: { type: "string" },
  set: { type: "string", multiple: true, default: [] as string[] },
  build: { type: "string" },
  push: { type: "boolean", default: false },
  yes: { type: "boolean", short: "y", default: false },
  out: { type: "string" },
  keep: { type: "string" },
  "skip-checks": { type: "boolean", default: false },
  email: { type: "string" },
  "delete-data": { type: "boolean", default: false },
} as const;

type Flag = keyof typeof OPTIONS;

const COMMON_FLAGS: readonly Flag[] = ["dir", "help", "version"];
const COMMAND_FLAGS = {
  setup: ["owner-email", "port", "url", "set", "build", "push", "yes", "skip-checks"],
  start: [],
  stop: [],
  status: [],
  logs: [],
  "sign-in-link": ["email"],
  upgrade: ["build"],
  backup: ["out", "keep"],
  restore: ["yes"],
  uninstall: ["delete-data", "yes"],
} as const satisfies Record<string, readonly Flag[]>;
type Command = keyof typeof COMMAND_FLAGS;

function isCommand(name: string): name is Command {
  return Object.hasOwn(COMMAND_FLAGS, name);
}

function parse(argv: readonly string[]) {
  try {
    return parseArgs({ args: [...argv], options: OPTIONS, allowPositionals: true, tokens: true });
  } catch (error) {
    throw new CliError(`${error instanceof Error ? error.message : error}\nSee: khizana --help`);
  }
}

function commandOf(parsed: ReturnType<typeof parse>): Command {
  const [name = "", ...rest] = parsed.positionals;
  const maxArguments = name === "restore" ? 1 : 0;
  if (!isCommand(name) || rest.length > maxArguments) {
    throw new CliError(`Unknown command: ${parsed.positionals.join(" ")}\nSee: khizana --help`);
  }
  const allowed: readonly string[] = [...COMMON_FLAGS, ...COMMAND_FLAGS[name]];
  for (const token of parsed.tokens) {
    if (token.kind === "option" && !allowed.includes(token.name)) {
      throw new CliError(`khizana ${name} has no option --${token.name}.\nSee: khizana --help`);
    }
  }
  return name;
}

/** The words for a failure we understand, or null for one that is a fault in this program. */
function messageOf(error: unknown): string | null {
  if (error instanceof CliError) return error.message;
  const { code, path } = error as NodeJS.ErrnoException;
  return code === undefined || path === undefined ? null : `${path} could not be used (${code}).`;
}

async function main(argv: readonly string[]): Promise<void> {
  const parsed = parse(argv);
  const { values, positionals } = parsed;
  if (values.version) {
    process.stdout.write(`${version}\n`);
    return;
  }
  if (values.help || positionals.length === 0) {
    process.stdout.write(HELP);
    return;
  }
  const directory = values.dir ?? defaultDirectory();
  switch (commandOf(parsed)) {
    case "setup":
      return setup({
        directory,
        port: values.port,
        url: values.url,
        ownerEmail: values["owner-email"],
        set: values.set,
        build: values.build,
        push: values.push,
        yes: values.yes,
        skipChecks: values["skip-checks"],
      });
    case "start":
      return start(directory);
    case "stop":
      return stop(directory);
    case "status":
      return status(directory);
    case "logs":
      return logs(directory);
    case "sign-in-link":
      return printSignInLink(directory, values.email);
    case "upgrade":
      return upgrade(directory, values.build);
    case "backup":
      return backup({ directory, out: values.out, keep: values.keep });
    case "restore":
      return restore({ directory, from: positionals[1], yes: values.yes });
    case "uninstall":
      return uninstall({ directory, deleteData: values["delete-data"], yes: values.yes });
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  if (error instanceof Cancelled) {
    clack.cancel("Nothing was changed.");
    process.exit(LEFT);
  }
  const message = messageOf(error);
  if (message === null) throw error;
  clack.log.error(message);
  process.exit(FAILED);
}
