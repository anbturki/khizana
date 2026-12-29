import { prepareSettings } from "./lib/prepare-settings";

// The app reads its settings while its modules load, so it is imported only once they are checked.
prepareSettings();
const { start } = await import("./index");
start();
