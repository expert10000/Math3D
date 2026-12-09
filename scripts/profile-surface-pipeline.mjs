import { createServer } from "node:http";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright";
import { ensureElectronExecutablePath } from "./ensure-electron-install.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const rendererRequire = createRequire(path.join(root, "renderer/package.json"));
const { build } = rendererRequire("esbuild");
const arg = name => process.argv.find(value => value.startsWith(`${name}=`))?.slice(name.length + 1);
const counts = (arg("--samples") ?? "10000,100000").split(",").map(Number);
const iterations = Number(arg("--iterations") ?? 12);
if (!counts.length || counts.some(n => !Number.isSafeInteger(n) || n < 4 || n > 100000) ||
    !Number.isSafeInteger(iterations) || iterations < 1 || iterations > 128) throw new RangeError("Use --samples=4..100000 and --iterations=1..128.");
const output = path.resolve(root, arg("--output") ?? "output/surface-pipeline/profile.json");
const aliases = Object.fromEntries(["core", "kernel", "renderer-web", "ui", "workbook", "api-client"].map(name => [`@math3d/${name}`, path.join(root, `packages/${name}/src/index.ts`)]));
aliases.three = path.join(root, "renderer/node_modules/three");
const compile = (entry, globalName) => build({ entryPoints: [path.join(root, entry)], bundle: true, write: false,
  format: "iife", platform: "browser", target: "es2022", globalName, alias: aliases, logLevel: "warning" });
const [profile, worker] = await Promise.all([
  compile("renderer/src/surfaceAnalysis/surfacePipelineProfile.ts", "SurfacePipelineProfile"),
  compile("renderer/src/workers/surfaceAnalysisWorker.ts", "SurfacePipelineWorker"),
]);
const script = profile.outputFiles[0].text, workerScript = worker.outputFiles[0].text;
const server = createServer((request, response) => {
  response.setHeader("Cache-Control", "no-store");
  if (request.url === "/profile.js" || request.url === "/worker.js") {
    response.setHeader("Content-Type", "text/javascript"); response.end(request.url === "/profile.js" ? script : workerScript); return;
  }
  if (request.url !== "/") { response.statusCode = 404; response.end(); return; }
  response.setHeader("Content-Type", "text/html");
  response.end('<!doctype html><html><head><meta charset="utf-8"><title>Surface pipeline profile</title></head><body><script src="/profile.js"></script></body></html>');
});
await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
const url = `http://127.0.0.1:${server.address().port}`;
const temp = mkdtempSync(path.join(os.tmpdir(), "math3d-surface-pipeline-"));
const main = path.join(temp, "main.cjs");
writeFileSync(main, `const {app,BrowserWindow}=require('electron');
app.whenReady().then(()=>{const window=new BrowserWindow({show:false,width:900,height:700,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});window.loadURL(process.argv.find(arg=>arg.startsWith('--profile-url=')).slice('--profile-url='.length));});
app.on('window-all-closed',()=>app.quit());\n`);
let app;
let timer;
try {
  const env = { ...process.env, APPDATA: temp, LOCALAPPDATA: temp }; delete env.ELECTRON_RUN_AS_NODE;
  app = await electron.launch({ executablePath: await ensureElectronExecutablePath(), args: [`--user-data-dir=${path.join(temp, "user-data")}`, main, `--profile-url=${url}`],
    cwd: root, env: Object.fromEntries(Object.entries(env).filter(([, value]) => typeof value === "string")) });
  const page = await app.firstWindow(); await page.waitForFunction(() => !!window.SurfacePipelineProfile?.runSurfacePipelineProfile);
  const cdp = await page.context().newCDPSession(page);
  const heapSnapshot = async () => {
    try { await cdp.send("HeapProfiler.collectGarbage"); return { supported: true, ...(await cdp.send("Runtime.getHeapUsage")) }; }
    catch (error) { return { supported: false, error: String(error.message ?? error) }; }
  };
  const heapBefore = await heapSnapshot();
  const result = await Promise.race([
    page.evaluate(args => window.SurfacePipelineProfile.runSurfacePipelineProfile(args), { workerUrl: `${url}/worker.js`, sampleCounts: counts, retentionIterations: iterations }),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Surface pipeline profile exceeded 180 seconds.")), 180000); }),
  ]);
  const workerDeadline = Date.now() + 3000;
  while (page.workers().length && Date.now() < workerDeadline) await new Promise(resolve => setTimeout(resolve, 50));
  const nativeWorkersAfterRun = page.workers().length;
  if (nativeWorkersAfterRun) throw new Error(`${nativeWorkersAfterRun} native Surface workers remained after the profile.`);
  const heapAfterClear = await heapSnapshot(); await cdp.detach();
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const report = { ...result, retention: { ...result.retention, nativeWorkersAfterRun },
    browserHeap: { scope: "CDP Runtime heap after requested GC; excludes process RSS and GPU/driver allocations", before: heapBefore, afterClear: heapAfterClear },
    provenance: { commit: git("rev-parse", "HEAD"),
    dirty: !!git("status", "--porcelain", "--untracked-files=all", "--", "renderer/src", "scripts/profile-surface-pipeline.mjs", "package.json"),
    node: process.version, generatedAt: new Date().toISOString(),
    profileBundleSha256: createHash("sha256").update(script).digest("hex"), workerBundleSha256: createHash("sha256").update(workerScript).digest("hex"),
    packageVersion: JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version } };
  mkdirSync(path.dirname(output), { recursive: true }); writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ output, scenarios: report.scenarios, retention: report.retention, browserHeap: report.browserHeap, provenance: report.provenance }, null, 2));
  if (process.argv.includes("--enforce-budgets") && report.scenarios.some(scenario => !scenario.withinBudget)) process.exitCode = 1;
} finally {
  clearTimeout(timer);
  try { await app?.close(); } finally {
    await new Promise(resolve => server.close(resolve));
    const resolved = path.resolve(temp), allowed = path.resolve(os.tmpdir()) + path.sep;
    if (!resolved.startsWith(allowed) || !path.basename(resolved).startsWith("math3d-surface-pipeline-")) throw new Error("Refusing to remove an unexpected profile path.");
    rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
