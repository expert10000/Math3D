import { createRequire } from "node:module";
import { arch, cpus, platform, release, totalmem } from "node:os";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { execFileSync } from "node:child_process";

const rendererRequire = createRequire(new URL("../renderer/package.json", import.meta.url));
const { build } = rendererRequire("esbuild");
const { outputFiles } = await build({
  entryPoints: [resolve("packages/core/src/rhStudy.ts"), resolve("packages/core/src/rhDirichlet.ts")],
  bundle: true, outdir: "unused", platform: "node", format: "esm", write: false,
});
const load = name => import("data:text/javascript;base64," +
  Buffer.from(outputFiles.find(file => file.path.endsWith(name + ".js")).contents).toString("base64"));
const { RH_STUDIES, defaultRHStudy, evaluateRHStudy } = await load("rhStudy");
const { rhPartialSums } = await load("rhDirichlet");

function measure(profile, calculate, runs = 20) {
  for (let i = 0; i < 5; i++) calculate();
  const timings = [];
  let retainedBytes = 0, maximumHeapChange = 0;
  for (let i = 0; i < runs; i++) {
    const before = process.memoryUsage().heapUsed;
    const start = performance.now();
    const result = calculate();
    timings.push(performance.now() - start);
    maximumHeapChange = Math.max(maximumHeapChange, process.memoryUsage().heapUsed - before);
    if (i === 0) retainedBytes = Buffer.byteLength(JSON.stringify(result));
  }
  timings.sort((a, b) => a - b);
  const quantile = p => Number(timings[Math.ceil(p * runs) - 1].toFixed(3));
  return { profile, runs, p50Ms: quantile(.5), p95Ms: quantile(.95), retainedBytes, maximumHeapChange };
}

if (process.argv.includes("--reference")) {
  const fixtures = Object.keys(RH_STUDIES).map(id => defaultRHStudy(id));
  const output = execFileSync(process.env.RH_PYTHON || "python", ["scripts/rh-lab-reference.py"],
    { input: JSON.stringify(fixtures), encoding: "utf8", windowsHide: true, timeout: 60_000 });
  const reference = JSON.parse(output);
  const rows = reference.rows.map((row, i) => {
    const state = fixtures[i];
    const result = evaluateRHStudy(state);
    const sample = result.probe?.sample;
    const native = row.id === "RH-S11" ? [result.candidates?.[0]?.t, 0] :
      sample?.status === "ok" ? [sample.value.re, sample.value.im] : null;
    const error = native?.every(Number.isFinite) ? Math.hypot(native[0] - row.pair[0], native[1] - row.pair[1]) : null;
    const nativeTiming = measure(row.id, () => evaluateRHStudy(state), reference.timedRuns);
    return { id: row.id, native, reference: row.pair, absoluteError: error,
      nativeStudyMs: { p50: nativeTiming.p50Ms, p95: nativeTiming.p95Ms },
      mpmathPointMs: { p50: row.p50Ms, p95: row.p95Ms },
      tolerance: 1e-10, status: error !== null && error <= 1e-10 ? "PASS" : "FAIL" };
  });
  console.log(JSON.stringify({ provider: reference.provider, version: reference.version,
    referenceBits: reference.referenceBits, timingBits: reference.timingBits, timedRuns: reference.timedRuns,
    timingScope: "Native study setup and plots versus mpmath point evaluation at the same probe parameters.",
    status: rows.every(row => row.status === "PASS") ? "PASS" : "FAIL", rows }, null, 2));
  if (rows.some(row => row.status === "FAIL")) process.exitCode = 1;
} else {
  const samples = [100, 1000, 10000].map(n => measure("dirichlet n=" + n,
    () => rhPartialSums({ re: 2, im: 3 }, n)));
  const field = defaultRHStudy("RH-S09");
  for (const size of [33, 65, 129]) samples.push(measure("zeta field " + size + "x" + size,
    () => evaluateRHStudy({ ...field, field: { ...field.field, size } })));
  console.log(JSON.stringify({ node: process.version, platform: platform(), release: release(), arch: arch(),
    cpu: cpus()[0]?.model, logicalCpus: cpus().length, physicalMemoryBytes: totalmem(), binaryBits: 53,
    preCancelledSample: rhPartialSums({ re: 2, im: 3 }, 10000, { signal: AbortSignal.abort() }).status,
    memoryNote: "Heap deltas are process observations with ordinary GC; retainedBytes is serialized output size.",
    samples }, null, 2));
}
