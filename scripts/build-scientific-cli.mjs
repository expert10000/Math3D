import { createRequire } from "node:module";

const requireRenderer = createRequire(new URL("../renderer/package.json", import.meta.url));
const { build } = requireRenderer("esbuild");

await build({
  entryPoints: ["tools/scientific-cli/main.ts"],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  outfile: "output/scientific-cli/math3d-science.mjs",
  packages: "bundle",
  logLevel: "info",
});
