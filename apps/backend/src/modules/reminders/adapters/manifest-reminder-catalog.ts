import type { MiniAppCatalog } from "../../mini-apps/core/catalog-port";
import type { DeclaredReminder, ReminderCatalog } from "../application/reminder-catalog";

export function createManifestReminderCatalog(apps: MiniAppCatalog): ReminderCatalog {
  return {
    async declaredFor(appIds) {
      return appIds.flatMap((app): readonly DeclaredReminder[] => {
        const reminders = apps.get(app)?.manifest.reminders ?? [];
        return reminders.map((reminder) => ({ app, ...reminder }));
      });
    },
  };
}
