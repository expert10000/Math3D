import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { arch, cpus, platform } from "node:os";
const require = createRequire(resolve("renderer/package.json"));
const { buildSync } = require("esbuild");
function bundle(platform, format) {
  return buildSync({
    stdin: {
      resolveDir: process.cwd(),
      contents: ["languageRuntime", "languageExtendedFixtures", "languageParser", "languageLowering"]
        .map((m) => 'export * from "./packages/core/src/' + m + '";')
        .join("\n"),
    },
    platform,
    format,
    bundle: true,
    write: false,
    globalName: "runtimeProfile",
  }).outputFiles[0].text;
}
const file = resolve("output/math/runtime-profile.cjs");
writeFileSync(file, bundle("node", "cjs"));
const api = require(file),
  runtime = api.createNativeRuntime();
const fixtures = api.extendedFixtures;
assert.equal(fixtures.length, 10);
const requests = fixtures.map(([, source]) => ({ version: 1, op: "evaluate", source }));
const { chromium } = createRequire(resolve("package.json"))("playwright");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
let web;
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle("browser", "iife") });
  web = await page.evaluate((requests) => {
    const runtime = runtimeProfile.createNativeRuntime();
    return requests.map((r) => runtime.execute(r));
  }, requests);
} finally {
  await browser.close();
}
const rows = [];
for (const [i, r] of requests.entries()) {
  const [id, source] = fixtures[i];
  const receipt = runtime.execute(r);
  assert.ok(receipt.evidence, JSON.stringify(receipt));
  const cli = JSON.parse(
    execFileSync(process.execPath, ["output/math/languageCli.cjs", "--api", JSON.stringify(r)], {
      encoding: "utf8",
    }),
  );
  assert.deepEqual(cli, receipt, id);
  assert.deepEqual(web[i], receipt, id);
  assert.deepEqual(runtime.execute({ ...r, op: "replay", expected: receipt.evidence }), receipt);
  const v = receipt.result.value;
  switch (id) {
    case "WL090":
      assert.equal(v, 2);
      break;
    case "WL091":
      assert.equal(v.display, "3");
      break;
    case "WL092":
      assert.deepEqual(v.data, [
        [
          [1, 0],
          [0, 0],
        ],
        [
          [0, 0],
          [0, 0],
        ],
      ]);
      break;
    case "WL093":
      assert.deepEqual(v.data[0], [3, 1]);
      assert.ok(v.evidence.residual < 1e-12);
      break;
    case "WL094":
      assert.equal(v.data, "6");
      break;
    case "WL095":
      assert.equal(v.data, -1);
      break;
    case "WL096":
      assert.deepEqual(v.data, [1, 0, 1]);
      break;
    case "WL097":
      assert.equal(v.data.rows[0].area, null);
      assert.ok(Math.abs(v.data.rows[2].area - 8 * Math.PI ** 2) < 1e-10);
      break;
    case "WL098":
      assert.equal(v.data, "6");
      break;
    case "WL099":
      assert.equal(v.display.replaceAll(" ", ""), "2*x");
      break;
    default:
      assert.fail("Missing invariant: " + id);
  }
  rows.push({ id, source, status: receipt.status, evidence: receipt.evidence });
}
const sampleSize = 40;
function sample(f) {
  const times = Array.from({ length: sampleSize }, () => {
    const t = performance.now();
    f();
    return performance.now() - t;
  }).sort((a, b) => a - b);
  return { p50: times[19], p95: times[37] };
}
const source = "1/3+1/6",
  request = { version: 1, op: "evaluate", source };
const timingsMs = {
  parse: sample(() => api.parseSessionProgram(source)),
  lowerIncludingParse: sample(() => api.lowerLanguage(source)),
  cold: sample(() => {
    runtime.clear();
    runtime.execute(request);
  }),
  warm: sample(() => runtime.execute(request)),
};
const report = {
  platform: platform(),
  arch: arch(),
  cpu: cpus()[0].model,
  node: process.version,
  chromium: browser.version(),
  commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  sampleSize,
  source,
  timingsMs,
  nodePeakRssKiB: process.resourceUsage().maxRSS,
  rows,
};
writeFileSync("output/math/runtime-profile.json", JSON.stringify(report, null, 2));
console.log("Verified", rows.length, "fixtures in API, CLI and Chromium", timingsMs);
