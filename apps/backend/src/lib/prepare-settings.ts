import { createLogger } from "@anbase/logger";
import { checkSettings, withDefaults } from "@khizana/settings";

const FAILED = 1;

/** Fills in the defaults and stops the process, naming each wrong setting and never its value. */
export function prepareSettings(): void {
  const settings = withDefaults(process.env);
  const problems = checkSettings(settings);
  if (problems.length > 0) {
    const logger = createLogger({ name: "settings", level: "error" });
    for (const { name, message } of problems) logger.fatal({ setting: name }, message);
    process.exit(FAILED);
  }
  for (const [name, value] of Object.entries(settings)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}
