import { createRequire } from "node:module";
import { resolve } from "node:path";
const {build}=createRequire(new URL("../renderer/package.json",import.meta.url))("esbuild");
await build({
  entryPoints:["tools/math/bench.ts","tools/math/journey.ts"],bundle:true,platform:"node",target:"node22",
  alias:{"@math3d/core":resolve("packages/core/src/index.ts"),"@math3d/kernel":resolve("packages/kernel/src/index.ts")},
  format:"cjs",outdir:"output/math",outExtension:{".js":".cjs"}
});
