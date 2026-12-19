import { createRequire } from "node:module";
import { resolve } from "node:path";
const {build}=createRequire(new URL("../renderer/package.json",import.meta.url))("esbuild");
await build({
  entryPoints:["tools/math/languageInventory.ts","tools/math/bench.ts","tools/math/journey.ts","tools/math/wolframEvidence.ts"],bundle:true,platform:"node",target:"node22",
  alias:{"@math3d/workbook":resolve("packages/workbook/src/index.ts"),"@math3d/core":resolve("packages/core/src"),"@math3d/kernel":resolve("packages/kernel/src/index.ts")},
  // The standalone CLI bundles the same validator that Electron loads from dist/shared.
  plugins:[{name:"math-worker-contract",setup(build){
    build.onResolve({filter:/^\.\.\/\.\.\/shared\/wolframTorusContract$/},()=>({
      path:resolve("packages/core/src/wolframTorusContract.ts")
    }));
    build.onResolve({filter:/^\.\.\/\.\.\/shared\/mathExecution$/},()=>({
      path:resolve("packages/core/src/mathExecution.ts")
    }));
  }}],
  format:"cjs",outdir:"output/math",outExtension:{".js":".cjs"}
});
