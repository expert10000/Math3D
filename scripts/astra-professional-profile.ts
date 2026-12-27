import { cpus, availableParallelism, totalmem, version } from "node:os";
import {
  applyGraph2DAuthoring, createEmptyGraph2DDocument, Graph2DPointTableStore, graph2DPointDomain,
  sampleGraph2DPointSeries,
} from "@math3d/core";
import { executeCurveWorkerRequest, type CurveWorkerRequest } from "../renderer/src/curveAnalysis/curveComputation";
import { computeMeshQualityReport } from "../renderer/src/mesh/meshQualityReport";
import { runMeshStudy } from "../renderer/src/studies/meshStudyModel";

const repeats = 20;
const warmups = 3;
const mib = (bytes: number) => +(bytes / 2 ** 20).toFixed(2);
const percentile = (values: number[], fraction: number) =>
  +values.sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1].toFixed(3);

async function profile(name: string, run: () => object | Promise<object>) {
  for (let i = 0; i < warmups; i++) await run();
  globalThis.gc?.();
  const rssBefore = process.memoryUsage.rss();
  const durations: number[] = [];
  const observedRss: number[] = [];
  let coverage: object = {};
  for (let i = 0; i < repeats; i++) {
    const start = performance.now();
    coverage = await run();
    durations.push(performance.now() - start);
    observedRss.push(process.memoryUsage.rss());
  }
  return { name, repeats, p50Ms: percentile(durations, .50), p95Ms: percentile(durations, .95),
    rssBeforeMiB: mib(rssBefore), maxObservedRssMiB: mib(Math.max(...observedRss)), coverage };
}

function grid(height: number) {
  const width = 250, pitch = width + 1;
  const positions = new Float32Array(pitch * (height + 1) * 3);
  const indices = new Uint32Array(width * height * 6);
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const vertex = y * pitch + x;
      positions.set([x, y, 0], vertex * 3);
      if (x < width && y < height)
        indices.set([vertex, vertex + 1, vertex + pitch + 1, vertex, vertex + pitch + 1, vertex + pitch], (y * width + x) * 6);
    }
  }
  return { label: `Plane ${width} × ${height}`, positions, indices };
}

async function main() {
  const mesh50 = grid(100), mesh100 = grid(200);
  const results = [
    await profile("Mesh guided quality and curvature, 50k triangles", () => {
      const result = runMeshStudy({ stage: "quality", source: mesh50 });
      if (result.stage !== "quality" || result.summary.faces !== 50_000 || !result.count) throw Error("Incomplete Mesh profile");
      return { faces: result.summary.faces, curvatureFaces: result.count, openBoundaryEdges: result.summary.boundaryEdgeCount };
    }),
    await profile("Mesh full quality metrics, 100k triangles", () => {
      const result = computeMeshQualityReport(mesh100);
      if (result.faceCount !== 100_000 || result.topology.degenerateFaceCount) throw Error("Incomplete Mesh report");
      return { faces: result.faceCount, openBoundaryEdges: result.topology.boundaryEdgeCount };
    }),
  ];

  const rows = Array.from({ length: 10_000 }, (_, i) => ({ id: `row_${i + 1}`, x: i / 1000,
    y: i === 5000 ? null : Math.sin(i / 100) }));
  const store = new Graph2DPointTableStore();
  const table = store.publish(rows);
  const scene = applyGraph2DAuthoring(createEmptyGraph2DDocument("profile"), { type: "create-point-series",
    draft: { label: "Sine samples", table, domain: graph2DPointDomain(rows), mode: "line",
      style: { color: "#00695f", visible: true, lineWidth: 2, lineStyle: "solid" } } });
  const series = scene.source.objects[0];
  if (series.kind !== "point-series") throw Error("Missing Graph source table");
  results.push(await profile("Graph line preview, 10k raw rows and 800 display samples", () => {
    const result = sampleGraph2DPointSeries(series, rows, 800);
    if (result.state !== "downsampled" || result.segments.length !== 2) throw Error("Graph preview lost the gap");
    return { rawRows: store.resolve(table)?.length, samples: result.samplesEvaluated, segments: result.segments.length };
  }));

  for (const [workload, targetCount] of [["1k", 1000], ["10k", 10_000], ["100k", 100_000]] as const) {
    const request: CurveWorkerRequest = {
      requestId: workload, operation: "sampling", curveId: "profile", curveRevision: 1, curveFingerprint: "profile-v1",
      dependencies: [], backendVersion: "curve-worker-v1", tolerance: 1e-5, targetCount, workload,
      positions: new Float64Array([0, 0, 0, .5, 1, 0, 1, 0, 0]), consumers: ["viewport", "plots", "curve-mesh"],
    };
    results.push(await profile(`Curves native recorded-path sampling, ${workload}`, async () => {
      const result = await executeCurveWorkerRequest(request, () => {}, () => false);
      if (result.output.length !== targetCount * 3) throw Error("Incomplete Curves samples");
      return { samples: result.output.length / 3, outputBytes: result.output.byteLength };
    }));
  }
  console.log(JSON.stringify({ date: new Date().toISOString(), os: version(), cpu: cpus()[0]?.model,
    logicalProcessors: availableParallelism(), ramMiB: mib(totalmem()), node: process.version, warmups, results }, null, 2));
}

void main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
