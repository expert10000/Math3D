import { BufferGeometry, Float32BufferAttribute, PerspectiveCamera, Points, PointsMaterial, Scene, WebGLRenderer } from "three";
import { analyzeParametricDifferentialPoint } from "./differentialGeometry";
import type { SurfaceCurvatureFieldPayload } from "./contracts";
import type { SurfaceCurvatureFieldSource } from "./surfaceCurvature";
import { runSurfaceCurvatureWorker, type SurfaceCurvatureWorkerMetrics } from "./surfaceCurvatureWorkerClient";
import { SurfaceAnalysisScheduler, surfaceAnalysisBufferBytes, SURFACE_ANALYSIS_PERFORMANCE_BUDGETS_MS } from "./scheduler";

/** Controlled analytic truth fixture; all derivatives use the production numerical engine. */
export function createSurfacePipelineProfileSource(sampleCount: number): SurfaceCurvatureFieldSource {
  if (!Number.isSafeInteger(sampleCount) || sampleCount < 4 || sampleCount > 100_000) throw new RangeError("Profile sample count must be 4–100000.");
  const columns = Math.ceil(Math.sqrt(sampleCount)), rows = Math.ceil(sampleCount / columns);
  const parameters = new Float64Array(sampleCount * 2), positions = new Float64Array(sampleCount * 3);
  const K = new Float64Array(sampleCount), H = new Float64Array(sampleCount), k1 = new Float64Array(sampleCount), k2 = new Float64Array(sampleCount);
  const d1 = new Float64Array(sampleCount * 3), d2 = new Float64Array(sampleCount * 3);
  const validityMask = new Uint8Array(sampleCount), uncertaintyMask = new Uint8Array(sampleCount), directionValidityMask = new Uint8Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const u = (i % columns) / (columns - 1) * 2 * Math.PI, v = -1 + Math.floor(i / columns) / (rows - 1) * 2;
    const point = analyzeParametricDifferentialPoint({ evaluate: (u, v) => [Math.cos(u), Math.sin(u), v], u, v,
      domain: { u: { min: 0, max: 2 * Math.PI, periodic: true }, v: { min: -1, max: 1 } } });
    parameters.set([u, v], i * 2); positions.set(point.jet?.position ?? [NaN, NaN, NaN], i * 3);
    K[i] = point.gaussianCurvature ?? NaN; H[i] = point.meanCurvature ?? NaN;
    k1[i] = point.principalCurvatures?.[0] ?? NaN; k2[i] = point.principalCurvatures?.[1] ?? NaN;
    validityMask[i] = Number(point.masks.valid); uncertaintyMask[i] = Number(point.masks.uncertain);
    if (point.principalDirections) { d1.set(point.principalDirections[0], i * 3); d2.set(point.principalDirections[1], i * 3); directionValidityMask[i] = 1; }
  }
  return { sampleCount, parameters, positions, K, H, k1, k2, d1, d2, validityMask, uncertaintyMask, directionValidityMask };
}

const yieldToRenderer = () => new Promise<void>(resolve => setTimeout(resolve, 0));

/** Diagnostic fixture: real numerical derivatives, production worker/client, and a completed Three.js GPU draw. */
export async function runSurfacePipelineProfile(args: { workerUrl: string; sampleCounts?: number[]; retentionIterations?: number }) {
  const sampleCounts = args.sampleCounts ?? [10_000, 100_000], iterations = args.retentionIterations ?? 12;
  if (!sampleCounts.length || sampleCounts.some(n => !Number.isSafeInteger(n) || n < 4 || n > 100_000) ||
      !Number.isSafeInteger(iterations) || iterations < 1 || iterations > 128) throw new RangeError("Invalid Surface pipeline profile limits.");
  const canvas = document.createElement("canvas"); canvas.width = 800; canvas.height = 600; document.body.append(canvas);
  const renderer = new WebGLRenderer({ canvas, antialias: false }); renderer.setSize(800, 600, false);
  const scene = new Scene(), camera = new PerspectiveCamera(45, 800 / 600, .1, 100); camera.position.set(4, 3, 4); camera.lookAt(0, 0, 0);
  const activeWorkers = new Set<Worker>(); let createdWorkers = 0;
  const createWorker = () => {
    const worker = new Worker(args.workerUrl); activeWorkers.add(worker); createdWorkers++;
    const terminate = worker.terminate.bind(worker);
    worker.terminate = () => { if (activeWorkers.delete(worker)) terminate(); };
    return worker;
  };
  const scheduler = new SurfaceAnalysisScheduler<SurfaceCurvatureFieldPayload>();
  const scenarios = [];
  let retainedSource: SurfaceCurvatureFieldSource | null = null;
  let peakCacheBufferBytes = 0;
  try {
    for (const sampleCount of sampleCounts) {
      const started = performance.now(), source = createSurfacePipelineProfileSource(sampleCount), derivativesMs = performance.now() - started;
      let metrics: SurfaceCurvatureWorkerMetrics | null = null;
      const field = await runSurfaceCurvatureWorker({ requestId: `profile:${sampleCount}`, surfaceRevision: 1, source,
        options: { histogramBins: 16 }, signal: new AbortController().signal, createWorker, onMetrics: value => { metrics = value; } });
      if (!metrics || field.validDomainCount !== sampleCount || source.K.length !== sampleCount ||
          !field.meanCurvature.every(value => Math.abs(value - .5) < 2e-4) ||
          !field.gaussianCurvature.every(value => Math.abs(value) < 2e-4)) throw new Error("Surface pipeline truth/ownership check failed.");
      const publishAt = performance.now(), geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(field.positions, 3));
      const colors = new Float32Array(sampleCount * 3);
      for (let i = 0; i < sampleCount; i++) { colors[i * 3] = Math.min(1, Math.abs(field.meanCurvature[i])); colors[i * 3 + 2] = 1 - colors[i * 3]; }
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      const material = new PointsMaterial({ size: .015, vertexColors: true }), points = new Points(geometry, material); scene.add(points);
      await yieldToRenderer(); renderer.render(scene, camera); renderer.getContext().finish(); await yieldToRenderer();
      const publicationMs = performance.now() - publishAt, totalMs = performance.now() - started;
      const budgetMs = sampleCount <= 10_000 ? SURFACE_ANALYSIS_PERFORMANCE_BUDGETS_MS.samples10k : SURFACE_ANALYSIS_PERFORMANCE_BUDGETS_MS.samples100k;
      scenarios.push({ sampleCount, derivativesMs, ...(metrics as SurfaceCurvatureWorkerMetrics), publicationMs, totalMs, budgetMs,
        withinBudget: totalMs <= budgetMs, sourceBufferBytes: surfaceAnalysisBufferBytes(source),
        resultBufferBytes: surfaceAnalysisBufferBytes(field), rendererAttributeBytes: surfaceAnalysisBufferBytes(geometry.attributes),
        validSamples: field.validDomainCount, drawCalls: renderer.info.render.calls });
      scene.remove(points); geometry.dispose(); material.dispose(); retainedSource = source;
    }
    for (let revision = 1; revision <= iterations; revision++) {
      const job = await scheduler.run({ requestId: `retention:${revision}`, surfaceRevision: revision, cacheKey: `retention:${revision}`,
        compute: signal => runSurfaceCurvatureWorker({ requestId: `retention:${revision}`, surfaceRevision: revision, source: retainedSource!,
          options: { histogramBins: 16 }, signal, createWorker }), publish: () => {} });
      if (!job.value || activeWorkers.size) throw new Error("Surface worker lifecycle check failed.");
      const stats = scheduler.getCacheStats(); peakCacheBufferBytes = Math.max(peakCacheBufferBytes, stats.bufferBytes);
      if (stats.bufferBytes > stats.maxBytes || stats.entryCount > stats.maxEntries) throw new Error("Surface cache exceeded its retention budget.");
    }
    const retained = scheduler.getCacheStats(); scheduler.clearCache();
    return { version: 1, scope: "Controlled unit-cylinder fixture: numerical derivatives → production worker transfer/field → Three.js point-field GPU draw; repeated worker/cache retention",
      userAgent: navigator.userAgent, renderer: renderer.getContext().getParameter(renderer.getContext().RENDERER), scenarios,
      retention: { sampleCount: retainedSource!.sampleCount, iterations, createdWorkers, activeWorkers: activeWorkers.size,
        peakCacheBufferBytes, retained, afterClear: scheduler.getCacheStats() },
      limitations: ["Point-field rendering fixture, not a complete App UI journey.", "Buffer counts exclude JavaScript object/heap, driver and GPU allocation overhead.",
        "Latency is hardware dependent; worker round trip includes startup, compute, and transport.",
        "Publication includes attributes, a completed WebGL draw and event-loop yields, not monitor presentation."] };
  } finally {
    scheduler.clearCache(); for (const worker of activeWorkers) worker.terminate(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
  }
}
