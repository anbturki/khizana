import * as clack from "@clack/prompts";
import { INSTALL_LABEL, VOLUMES } from "../compose-file";
import { compose, docker, lastLines, projectName, requireDocker } from "../docker";
import { Cancelled, CliError } from "../errors";
import { deleteHome, type Install, requireInstall } from "../home";
import { removeLocalImages } from "../images";
import { confirm } from "../prompts";

export interface UninstallOptions {
  readonly directory: string;
  readonly deleteData: boolean;
  readonly yes: boolean;
}

/** This install's own volumes; one that carries another label is never returned. */
async function ownVolumes(install: Install): Promise<readonly string[]> {
  const names: string[] = [];
  for (const volume of VOLUMES) {
    const name = `${projectName(install)}_${volume}`;
    const format = `{{index .Labels "${INSTALL_LABEL}"}}`;
    const result = await docker(["volume", "inspect", "--format", format, name]);
    if (result.code === 0 && result.stdout.trim() === install.id) names.push(name);
  }
  return names;
}

function describe(
  options: UninstallOptions,
  directory: string,
  volumes: readonly string[],
): string {
  if (!options.deleteData) {
    return `Removes the containers. Keeps your data (${volumes.join(", ")}) and ${directory}.`;
  }
  return `Removes the containers and deletes all of your data for good:\n${[...volumes, directory].join("\n")}`;
}

async function requireConsent(options: UninstallOptions): Promise<void> {
  if (options.yes) return;
  if (!process.stdin.isTTY) throw new CliError("Add --yes to uninstall without being asked.");
  const question = options.deleteData ? "Delete everything? This cannot be undone." : "Continue?";
  if (!(await confirm(question, false))) throw new Cancelled();
}

export async function uninstall(options: UninstallOptions): Promise<void> {
  const home = requireInstall(options.directory);
  await requireDocker();
  const volumes = await ownVolumes(home.install);
  clack.log.message(describe(options, home.directory, volumes));
  await requireConsent(options);

  const down = await compose(home, ["down", "--remove-orphans"]);
  if (down.code !== 0) throw new CliError(lastLines(down.stderr));
  if (!options.deleteData) {
    clack.log.success("Removed. Your data is kept: npx khizana start brings it back.");
    return;
  }
  for (const name of volumes) {
    const removed = await docker(["volume", "rm", name]);
    if (removed.code !== 0) throw new CliError(lastLines(removed.stderr));
  }
  await removeLocalImages(home.install.images);
  const isGone = deleteHome(home);
  clack.log.success("Removed, with all data.");
  if (!home.install.images.local) {
    const { api, web } = home.install.images;
    clack.log.info(`The downloaded images are kept: docker image rm ${api} ${web}`);
  }
  if (!isGone) clack.log.warn(`${home.directory} holds files Khizana did not write, so it stays.`);
}
