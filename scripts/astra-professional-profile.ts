import { cpus, availableParallelism, totalmem, version } from "node:os";
import {
  applyGraph2DAuthoring, checkSolid, createEmptyGraph2DDocument, exampleBox, Graph2DPointTableStore,
  graph2DPointDomain, inspectGraph2DFunctionPoint, sampleGraph2DPointSeries, type Curve3D,
} from "@math3d/core";
import { executeCurveWorkerRequest, type CurveWorkerRequest } from "../renderer/src/curveAnalysis/curveComputation";
import { computeMeshQualityReport } from "../renderer/src/mesh/meshQualityReport";
import { DEFAULT_MESH_REFERENCE, meshReferenceFixture, verifyMeshNumerically } from "../renderer/src/mesh/meshReportVerification";
import { curveStudy, recordedStations } from "../renderer/src/studies/curveStudy";
import { runGraphStudy } from "../renderer/src/studies/graphStudyModel";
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
  return { name, repeats, p50Ms: percentile(durations, .50), p95Ms: percentile(durations, .95), maximumMs: Math.max(...durations),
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

async function referenceProfiles() {
  const box = exampleBox();
  const sheet = { positions: Float32Array.of(0,0,0, 1,0,0, 1,1,0, 0,1,0), indices: Uint32Array.of(0,1,2, 0,2,3) };
  const bowTie = { positions: Float32Array.of(0,0,0, 1,0,0, 0,1,0, -1,0,0, 0,-1,0), indices: Uint32Array.of(0,1,2, 0,3,4) };
  const results = [];
  for (const [label, source, closed] of [["box", box, true], ["open sheet", sheet, false], ["bow-tie", bowTie, false]] as const) {
    results.push(await profile(`Mesh reference · ${label}`, () => {
      const report = checkSolid(source);
      if (closed ? report.status !== "valid" || report.volume !== 24 : report.status !== "invalid" || report.volume !== null)
        throw Error(`Unqualified solid result for ${label}`);
      const quality = computeMeshQualityReport({ ...source, positions: Float32Array.from(source.positions), indices: Uint32Array.from(source.indices) });
      return { topology: closed ? "closed indexed shell" : "open indexed triangles", status: report.status,
        faces: quality.faceCount, boundaryEdges: quality.topology.boundaryEdgeCount, volume: report.volume,
        volumeError: report.volume === null ? null : Math.abs(report.volume - 24), exactVolume: report.exactVolume };
    }));
  }
  for (const kind of ["sphere", "torus"] as const) {
    const source = meshReferenceFixture(kind, 2);
    const spec = { ...DEFAULT_MESH_REFERENCE, kind, refinements: 0 };
    results.push(await profile(`Mesh reference · ${kind}`, () => {
      const report = verifyMeshNumerically(source, kind, spec, 0);
      const level = report.levels[0];
      if (!level || !level.K || !level.H || level.valid !== source.positions.length / 3) throw Error(`Incomplete ${kind} curvature`);
      return { topology: "closed indexed analytic reference", status: report.status, spec, level, fitError: report.fitMaximumError };
    }));
  }
  for (const expression of ["1/x", "tan(x)", "abs(x)", "sin(1000000*x)", "x^2"]) {
    results.push(await profile(`Graph reference · ${expression}`, () => {
      const result = runGraphStudy({ example: "custom", expression, coefficient: 0, min: 0, max: 2, tolerance: 1e-6, seed: 1 });
      if (result.kind !== "function") throw Error("Missing Graph function result");
      const { artifact } = result.series[0];
      const cusp = expression === "abs(x)", quadratic = expression === "x^2";
      const probe = inspectGraph2DFunctionPoint(result.document, result.objectId, quadratic ? 1 : 0);
      const analyticIntegral = cusp ? 2 : quadratic ? 8 / 3 : null;
      const analyticSlope = quadratic ? 2 : null;
      const value = result.restricted ? null : result.integral.value;
      const error = value === null || analyticIntegral === null ? null : Math.abs(value - analyticIntegral);
      const slope = probe?.differential?.slope ?? null;
      if (analyticIntegral === null ? !result.restricted : error === null || error > 1e-6 || slope !== analyticSlope)
        throw Error(`Unqualified Graph reference ${expression}`);
      return { status: result.restricted ? "unresolved" : result.integral.status, restriction: result.restriction,
        samples: artifact.samplesEvaluated, samplingCap: 4096, segments: artifact.segments.length,
        unresolvedIntervals: artifact.unresolvedIntervals?.length ?? 0, analyticIntegral, integral: value, error, analyticSlope, slope };
    }));
  }
  results.push(await profile("Curves reference · recorded line", () => {
    const row = recordedStations([[0,0,0], [3,4,0]], false);
    if (row.total !== 5) throw Error("Unexpected recorded line length");
    return { status: "exact chord length", vertices: row.points.length, analytic: 5, length: row.total, error: 0 };
  }));
  for (const pitch of [0, .2]) {
    const name = pitch ? "helix" : "circle";
    const source: Curve3D = { id: name, name, kind: "parametric", family: "parametric", dimension: 3,
      domain: { tMin: 0, tMax: 2 * Math.PI, closed: pitch === 0 }, eval: t => ({ x: Math.cos(t), y: Math.sin(t), z: pitch * t }),
      derivative: t => ({ x: -Math.sin(t), y: Math.cos(t), z: pitch }),
      secondDerivative: t => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }) };
    results.push(await profile(`Curves reference · ${name}`, () => {
      const result = curveStudy(source, 128, pitch ? "helix3d" : "circle2d");
      if (result.singular.length || !result.errors || result.errors.length > .001 || result.errors.curvature === null || result.errors.curvature > 1e-10)
        throw Error(`Unqualified ${name} reference`);
      return { status: "sampled estimate", stations: result.samples.length, singular: result.singular.length,
        analytic: result.reference, length: result.length, errors: result.errors };
    }));
  }
  const cusp: Curve3D = { id: "cusp", name: "Cusp", kind: "parametric", family: "parametric", dimension: 3,
    domain: { tMin: -1, tMax: 1 }, eval: t => ({ x: t ** 2, y: t ** 3, z: 0 }),
    derivative: t => ({ x: 2 * t, y: 3 * t ** 2, z: 0 }) };
  results.push(await profile("Curves reference · cusp", () => {
    const result = curveStudy(cusp, 128);
    const middle = result.field.points[64];
    if (!result.singular.includes(64) || middle.curvature !== null) throw Error("Curve cusp was not masked");
    return { status: "undefined curvature at cusp", stations: result.samples.length, singular: result.singular.length, parameter: middle.t };
  }));
  return results;
}

async function workloadProfiles() {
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
  return results;
}

async function main() {
  const results = await (process.argv.includes("--references") ? referenceProfiles() : workloadProfiles());
  console.log(JSON.stringify({ date: new Date().toISOString(), os: version(), cpu: cpus()[0]?.model,
    logicalProcessors: availableParallelism(), ramMiB: mib(totalmem()), node: process.version, warmups, results }, null, 2));
}

void main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
