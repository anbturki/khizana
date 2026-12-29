import { copyFile, rm } from "node:fs/promises";
import { join } from "node:path";
import packageJson from "../package.json" with { type: "json" };

const ROOT = join(import.meta.dir, "..");
const DIST = join(ROOT, "dist");

await rm(DIST, { recursive: true, force: true });
const result = await Bun.build({
  entrypoints: [join(ROOT, "src", "index.ts")],
  outdir: DIST,
  target: "node",
  // Ours is bundled because it is not published; these two are ordinary dependencies.
  external: Object.keys(packageJson.dependencies),
  banner: "#!/usr/bin/env node",
  define: { __VERSION__: JSON.stringify(packageJson.version) },
});
if (!result.success) throw new AggregateError(result.logs, "The build failed.");
for (const name of ["LICENSE", "NOTICE"]) {
  await copyFile(join(ROOT, "..", "..", name), join(ROOT, name));
}
