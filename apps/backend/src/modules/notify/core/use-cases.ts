import { createInboxReads } from "./inbox-reads";
import { createSendNotification } from "./send-notification";
import { createSettingsUseCases } from "./settings-use-cases";
import type { NotifyUseCaseDeps } from "./use-case-deps";
import type { NotifyUseCases } from "./use-case-types";

export type { NotifyTxScope, NotifyUseCaseDeps } from "./use-case-deps";
export { NOTIFY_RATE_WINDOW_MS } from "./use-case-deps";

export function createNotifyUseCases(deps: NotifyUseCaseDeps): NotifyUseCases {
  return {
    ...createSendNotification(deps),
    ...createInboxReads(deps),
    ...createSettingsUseCases(deps),
  };
}
