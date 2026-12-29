import type { HostPermission, MiniAppFactory } from "@khizana/host-sdk";
import { clientCallPracticeApp } from "@khizana/mini-app-client-call-practice";
import { fixtureMiniApp } from "@khizana/mini-app-fixture";
import { gymApp } from "@khizana/mini-app-gym";
import { mailboxApp } from "@khizana/mini-app-mailbox";
import { workApp } from "@khizana/mini-app-work";

export const FIRST_PARTY_MINI_APP_IDS = [
  "fixture",
  "client-call-practice",
  "gym",
  "mailbox",
  "work",
] as const;
export type FirstPartyMiniAppId = (typeof FIRST_PARTY_MINI_APP_IDS)[number];

/** Apps that ship with the host. Which of them a deployment runs is `HOST_MINI_APPS`. */
export const FIRST_PARTY_MINI_APPS = {
  fixture: fixtureMiniApp,
  "client-call-practice": clientCallPracticeApp,
  gym: gymApp,
  mailbox: mailboxApp,
  work: workApp,
} as const satisfies Record<FirstPartyMiniAppId, MiniAppFactory<HostPermission, HostPermission>>;
