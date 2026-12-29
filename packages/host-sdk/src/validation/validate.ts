import type { ValidationIssue } from "@anbase/errors";
import { compareVersions, parseVersion } from "@anbase/version-gate";
import {
  HOST_PERMISSIONS,
  type HostPermission,
  isMiniAppAccent,
  MINI_APP_ACCENTS,
  RESERVED_APP_IDS,
} from "@khizana/shared/host";
import type { MiniApp } from "../mini-app";
import { mcpToolName } from "../operation";
import { checkDataTransfer } from "./data-transfer";
import { checkEvents } from "./events";
import { checkFiles } from "./files";
import { findDuplicates, IssueList } from "./issues";
import { checkJobs } from "./jobs";
import { checkMailReceiver } from "./mail";
import { checkOperations } from "./operations";
import { checkReferences } from "./references";
import { checkReminders } from "./reminders";
import { checkRubrics } from "./rubrics";
import type { ValidationOptions } from "./validation-options";
import { checkWidgets } from "./widgets";

const APP_ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const TOOLS_PREFIX_PATTERN = /^[a-z][a-z0-9]*$/;

function isReservedAppId(id: string): boolean {
  return RESERVED_APP_IDS.some((reserved) => reserved === id);
}

function isHostPermission(value: string): value is HostPermission {
  return HOST_PERMISSIONS.some((permission) => permission === value);
}

function checkIdentity(app: MiniApp, issues: IssueList): void {
  const { id, mcp } = app.manifest;
  if (!APP_ID_PATTERN.test(id)) {
    issues.add(
      `${id}.id`,
      "An app id is lowercase words joined by dashes, starting with a letter.",
    );
  }
  if (isReservedAppId(id)) issues.add(`${id}.id`, `App id ${id} is reserved by the host.`);
  if (!TOOLS_PREFIX_PATTERN.test(mcp.toolsPrefix)) {
    issues.add(`${id}.mcp.toolsPrefix`, "A tools prefix is lowercase letters and digits.");
  }
  if (isReservedAppId(mcp.toolsPrefix)) {
    issues.add(`${id}.mcp.toolsPrefix`, `Tools prefix ${mcp.toolsPrefix} is reserved by the host.`);
  }
}

function checkAccent(app: MiniApp, issues: IssueList): void {
  const { id, accent } = app.manifest;
  if (accent !== undefined && !isMiniAppAccent(accent)) {
    issues.add(`${id}.accent`, `An accent is one of ${MINI_APP_ACCENTS.join(", ")}.`);
  }
}

function checkVersions(app: MiniApp, hostVersion: string, issues: IssueList): void {
  const { id, version, minHostVersion } = app.manifest;
  if (parseVersion(version) === null) {
    issues.add(`${id}.version`, "A version is major.minor.patch.");
  }
  if (parseVersion(minHostVersion) === null) {
    issues.add(`${id}.minHostVersion`, "A version is major.minor.patch.");
    return;
  }
  const comparison = compareVersions(hostVersion, minHostVersion);
  if (comparison !== null && comparison < 0) {
    issues.add(
      `${id}.minHostVersion`,
      `The app needs host ${minHostVersion}; this host is ${hostVersion}.`,
    );
  }
}

function checkPermissions(app: MiniApp, issues: IssueList): void {
  const { id, permissions } = app.manifest;
  const declared: readonly string[] = [...permissions.required, ...permissions.optional];
  for (const permission of declared) {
    if (!isHostPermission(permission)) {
      issues.add(`${id}.permissions`, `${permission} is not a host permission.`);
    }
  }
  for (const duplicate of findDuplicates(declared)) {
    issues.add(
      `${id}.permissions`,
      `${duplicate} is listed more than once across required and optional.`,
    );
  }
}

export function validateMiniApp(
  app: MiniApp,
  hostVersion: string,
  options: ValidationOptions = {},
): readonly ValidationIssue[] {
  const issues = new IssueList();
  if (parseVersion(hostVersion) === null) {
    issues.add("host.version", "A version is major.minor.patch.");
  }
  checkIdentity(app, issues);
  checkAccent(app, issues);
  checkVersions(app, hostVersion, issues);
  checkPermissions(app, issues);
  checkOperations(app, issues);
  checkEvents(app, issues);
  checkJobs(app, options, issues);
  checkMailReceiver(app, issues);
  checkFiles(app, issues);
  checkReminders(app, issues);
  checkRubrics(app, issues);
  checkDataTransfer(app, issues);
  checkWidgets(app, issues);
  checkReferences(app, issues);
  return issues.toArray();
}

function toolNames(app: MiniApp): readonly string[] {
  return app.operations.map((operation) =>
    mcpToolName(app.manifest.mcp.toolsPrefix, operation.spec.id),
  );
}

function telegramCommands(app: MiniApp): readonly string[] {
  const commands = app.operations.map((operation) => operation.spec.telegram?.command);
  return commands.filter((command): command is string => command !== undefined);
}

export function validateCatalog(
  apps: readonly MiniApp[],
  hostVersion: string,
  options: ValidationOptions = {},
): readonly ValidationIssue[] {
  const issues = new IssueList();
  for (const app of apps) issues.addAll(validateMiniApp(app, hostVersion, options));

  for (const duplicate of findDuplicates(apps.map((app) => app.manifest.id))) {
    issues.add("catalog", `App id ${duplicate} is registered more than once.`);
  }
  for (const duplicate of findDuplicates(apps.flatMap(toolNames))) {
    issues.add("catalog", `Tool name ${duplicate} is used by more than one operation.`);
  }
  for (const duplicate of findDuplicates(apps.flatMap(telegramCommands))) {
    issues.add("catalog", `Command ${duplicate} is used by more than one operation.`);
  }
  return issues.toArray();
}
