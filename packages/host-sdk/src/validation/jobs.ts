import { RECURRING_JOB_INPUT } from "../job";
import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";
import { declaresAny, PORT_PERMISSIONS } from "./port-permissions";
import type { ValidationOptions } from "./validation-options";

const JOB_ID_PATTERN = /^[a-z][a-z0-9_]*$/;

type AnyJob = NonNullable<MiniApp["jobs"]>[number];

function checkRecurring(
  id: string,
  job: AnyJob,
  options: ValidationOptions,
  issues: IssueList,
): void {
  const recurring = job.spec.recurring;
  if (recurring === undefined) return;
  const at = `${id}.jobs.${job.spec.id}`;
  if (!job.spec.input.safeParse(RECURRING_JOB_INPUT).success) {
    issues.add(`${at}.input`, "A recurring job gets no input, so its schema must accept {}.");
  }
  const cronParses = options.validCron?.(recurring.cron) ?? true;
  if (!cronParses) {
    issues.add(`${at}.recurring.cron`, "The cron does not parse: five fields, in UTC.");
  }
}

export function checkJobs(app: MiniApp, options: ValidationOptions, issues: IssueList): void {
  const { id } = app.manifest;
  const jobs = app.jobs ?? [];
  for (const job of jobs) {
    if (!JOB_ID_PATTERN.test(job.spec.id)) {
      issues.add(`${id}.jobs.${job.spec.id}.id`, "A job id is snake_case, starting with a letter.");
    }
    checkRecurring(id, job, options, issues);
  }
  for (const duplicate of findDuplicates(jobs.map((job) => job.spec.id))) {
    issues.add(`${id}.jobs`, `Job id ${duplicate} is declared more than once.`);
  }
  if (declaresAny(app, [PORT_PERMISSIONS.schedulerWrite]) && !jobs.length) {
    issues.add(`${id}.jobs`, "Permission scheduler.write needs at least one job.");
  }
}
