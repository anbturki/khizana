import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { CliError } from "./errors";
import { composePath, type Home, type Install } from "./home";

const PRIVATE_FILE = 0o600;
const MIN_COMPOSE = [2, 30] as const;
const TAIL_LINES = 25;
// A person's own compose variables would point our commands at another project.
const FOREIGN_VARIABLES = ["COMPOSE_FILE", "COMPOSE_PROJECT_NAME", "COMPOSE_PROFILES"] as const;

export interface Result {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

interface RunOptions {
  /** Shows the program's own output instead of collecting it. */
  readonly show?: boolean;
  /** Writes standard output to a new private file. */
  readonly outputFile?: string;
  /** Read as standard input. */
  readonly inputFile?: string;
}

function environment(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const name of FOREIGN_VARIABLES) delete env[name];
  return env;
}

export function docker(args: readonly string[], options: RunOptions = {}): Promise<Result> {
  const file = options.outputFile;
  const output = file === undefined ? "pipe" : openSync(file, "wx", PRIVATE_FILE);
  const input = options.inputFile === undefined ? "ignore" : openSync(options.inputFile, "r");
  const stdio = options.show ? "inherit" : ([input, output, "pipe"] as const);
  return new Promise((done, fail) => {
    const child = spawn("docker", [...args], { env: environment(), stdio: stdio as "pipe" });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", () =>
      fail(new CliError("Docker was not found. Install it, then try again.")),
    );
    child.on("close", (code) => {
      if (typeof output === "number") closeSync(output);
      if (typeof input === "number") closeSync(input);
      done({ code: code ?? 1, stdout, stderr });
    });
  });
}

export function lastLines(text: string): string {
  return text.trim().split("\n").slice(-TAIL_LINES).join("\n");
}

export async function requireDocker(): Promise<void> {
  const engine = await docker(["info", "--format", "{{.ServerVersion}}"]);
  if (engine.code !== 0) throw new CliError("Docker is not running. Start it, then try again.");
  const compose = await docker(["compose", "version", "--short"]);
  const [major = 0, minor = 0] = compose.stdout.trim().replace(/^v/, "").split(".").map(Number);
  const [minMajor, minMinor] = MIN_COMPOSE;
  const isRecent = major > minMajor || (major === minMajor && minor >= minMinor);
  if (compose.code !== 0 || !isRecent) {
    throw new CliError(`Khizana needs Docker Compose ${MIN_COMPOSE.join(".")} or newer.`);
  }
}

export function projectName(install: Install): string {
  return `khizana-${install.id}`;
}

export function compose(
  home: Home & { readonly install: Install },
  args: readonly string[],
  options?: RunOptions,
): Promise<Result> {
  const project = ["--project-name", projectName(home.install), "--file", composePath(home)];
  return docker(["compose", ...project, ...args], options);
}
