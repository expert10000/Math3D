import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const require = createRequire(import.meta.url);
const esbuild = require("../renderer/node_modules/esbuild");
const root = resolve(import.meta.dirname, "..");
const directory = await mkdtemp(join(tmpdir(), "math3d-mkc01-"));
try {
  const bundle = join(directory, "core.cjs");
  await esbuild.build({ stdin: { contents: [
    'export { parseGraph2DExpression, evaluateGraph2DExpression } from "./packages/core/src/mathExpressionRealAst";',
    'export { compileExpression } from "./packages/core/src/mathExpressionLegacyReal";',
    'export { compileGraph2DNumericPreview, compileRealNumericPreview } from "./packages/core/src/mathematicalNumericPreview";',
  ].join("\n"), loader: "ts", resolveDir: root }, outfile: bundle, bundle: true, platform: "node", format: "cjs", logLevel: "silent" });
  const core = require(bundle);
  let seed = 0x1234abcd;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const n = 4096, rounds = 7;
  const graphSource = "sin(x)*exp(-x^2/4)+cos(2*x)", surfaceSource = "(2+cos(v))*sin(u)";
  const parsed = core.parseGraph2DExpression(graphSource, ["x"]);
  if (!parsed.ok) throw Error("Graph fixture rejected.");
  const graph = core.compileGraph2DNumericPreview(parsed.ast, ["x"]), surface = core.compileRealNumericPreview(surfaceSource, ["u", "v"]);
  const oldSurface = core.compileExpression(surfaceSource, ["u", "v"]).fn;
  if (!graph || !surface || !oldSurface) throw Error("Benchmark plans unavailable.");
  const cases = [
    { label: "Graph", expression: graphSource, plan: graph,
      bindings: Array.from({ length: n }, () => ({ x: 10 * random() - 5 })),
      legacy: b => { const r = core.evaluateGraph2DExpression(parsed.ast, b); if (!r.ok) throw Error(r.diagnostic.message); return r.value; } },
    { label: "Surface", expression: surfaceSource, plan: surface,
      bindings: Array.from({ length: n }, () => ({ u: 2 * Math.PI * random(), v: 2 * Math.PI * random() })),
      legacy: oldSurface },
  ];
  const results = cases.map(fixture => {
    const native = b => { const r = fixture.plan.evaluate(b); if (r.status !== "value" || typeof r.value !== "number") throw Error("Native sample unavailable."); return r.value; };
    let maxAbsoluteError = 0;
    for (const b of fixture.bindings) maxAbsoluteError = Math.max(maxAbsoluteError, Math.abs(native(b) - fixture.legacy(b)));
    if (maxAbsoluteError > 1e-12) throw Error("Parity threshold exceeded.");
    const measure = fn => {
      const start = performance.now(); let sum = 0;
      for (const b of fixture.bindings) sum += fn(b);
      return { elapsedMs: performance.now() - start, sum };
    };
    measure(native); measure(fixture.legacy);
    const times = { native: [], legacy: [] };
    let checksum = 0;
    for (let i = 0; i < rounds; i++) {
      for (const [mode, fn] of (i % 2 ? [["legacy", fixture.legacy], ["native", native]] : [["native", native], ["legacy", fixture.legacy]])) {
        const run = measure(fn); times[mode].push(run.elapsedMs); checksum = run.sum;
      }
    }
    const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
    return { label: fixture.label, expression: fixture.expression, samples: n, rounds, operationsPerNativePass: n * fixture.plan.instructionCount,
      maxAbsoluteError, checksum, nativeMedianMs: median(times.native), legacyMedianMs: median(times.legacy) };
  });
  process.stdout.write(JSON.stringify({ node: process.version, precision: "binary64", note: "Warm reusable-plan timing only; hardware, JIT and host load affect results. No speedup claim.", results }, null, 2) + "\n");
} finally { await rm(directory, { recursive: true, force: true }); }
