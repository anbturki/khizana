import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";
import { declaresAny, PORT_PERMISSIONS } from "./port-permissions";

function checkPublishes(app: MiniApp, issues: IssueList): void {
  const { id, events } = app.manifest;
  const at = `${id}.events.publishes`;
  for (const event of events.publishes) {
    if (!event.startsWith(`${id}.`)) issues.add(at, `Event ${event} must start with ${id}.`);
  }
  if (declaresAny(app, [PORT_PERMISSIONS.eventsPublish]) && !events.publishes.length) {
    issues.add(at, "Permission events.publish needs at least one published event.");
  }
}

function checkSubscribers(app: MiniApp, issues: IssueList): void {
  const { id, events } = app.manifest;
  const handled = (app.subscribers ?? []).map((subscriber) => subscriber.event);
  for (const event of handled) {
    if (!events.subscribes.includes(event)) {
      issues.add(`${id}.subscribers`, `Event ${event} is not in events.subscribes.`);
    }
  }
  for (const duplicate of findDuplicates(handled)) {
    issues.add(`${id}.subscribers`, `Event ${duplicate} has more than one subscriber.`);
  }
  for (const event of events.subscribes) {
    if (!handled.includes(event)) {
      issues.add(`${id}.events.subscribes`, `Event ${event} has no subscriber.`);
    }
  }
}

export function checkEvents(app: MiniApp, issues: IssueList): void {
  checkPublishes(app, issues);
  checkSubscribers(app, issues);
}
