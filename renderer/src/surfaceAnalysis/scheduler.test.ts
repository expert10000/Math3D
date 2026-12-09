import { describe, expect, it } from "vitest";
import { SurfaceAnalysisScheduler, createSurfaceAnalysisCacheKey, createSurfacePerformanceReport, shouldWorkerizeSurfaceAnalysis, surfaceTaskDependencies, surfaceAnalysisBufferBytes } from "./scheduler";

const keyInput = { surfaceId: "sphere", surfaceRevision: 2, representation: "parametric" as const, domain: "surface", samplingResolution: { u: 100, v: 100 }, analysisKind: "curvature" as const, parameters: { tolerance: 1e-6 }, method: "surface-sampling", dependencyRevisions: { "metric-forms": 3 } };

describe("Surface analysis scheduler", () => {
  it("creates stable complete cache keys and declares the dependency graph", () => {
    expect(createSurfaceAnalysisCacheKey(keyInput)).toBe(createSurfaceAnalysisCacheKey({ ...keyInput, parameters: { tolerance: 1e-6 } }));
    expect(createSurfaceAnalysisCacheKey({ ...keyInput, surfaceRevision: 3 })).not.toBe(createSurfaceAnalysisCacheKey(keyInput));
    expect(surfaceTaskDependencies("curvature")).toEqual(["metric-forms"]);
    expect(surfaceTaskDependencies("features")).toEqual(["principal-directions"]);
  });

  it("workerizes only heavy high-resolution tasks", () => {
    expect(shouldWorkerizeSurfaceAnalysis("curvature", 10_000)).toBe(true);
    expect(shouldWorkerizeSurfaceAnalysis("curvature", 9_999)).toBe(false);
    expect(shouldWorkerizeSurfaceAnalysis("derivatives", 100_000)).toBe(false);
  });

  it("publishes progress, caches results, and protects superseded jobs", async () => {
    const scheduler = new SurfaceAnalysisScheduler<number>(); const states: string[] = [];
    const first = await scheduler.run({ requestId: "a", surfaceRevision: 2, cacheKey: "key", publish: (job) => states.push(job.state), compute: async (_signal, progress) => { progress(0.5); return 42; } });
    const cached = await scheduler.run({ requestId: "b", surfaceRevision: 2, cacheKey: "key", publish: (job) => states.push(job.state), compute: () => 0 });
    expect(first.value).toBe(42); expect(cached).toMatchObject({ state: "cached", value: 42 });
    expect(states).toEqual(["queued", "running", "progressive", "ready", "cached"]);
  });

  it("withholds a cancelled curvature result even when its worker completes late", async () => {
    const scheduler = new SurfaceAnalysisScheduler<number>();
    const states: string[] = [];
    let release!: (value: number) => void;
    const pending = new Promise<number>(resolve => { release = resolve; });
    const running = scheduler.run({ requestId: "ridge-curvature", surfaceRevision: 2,
      cacheKey: "ridge-curvature:2", publish: job => states.push(job.state),
      compute: () => pending });
    scheduler.cancel();
    release(42);
    expect(await running).toMatchObject({ state: "cancelled", value: null });
    expect(scheduler.getCached("ridge-curvature:2")).toBeNull();
    expect(states).toEqual(["queued", "running", "cancelled"]);
    const retry = await scheduler.run({ requestId: "ridge-curvature-retry", surfaceRevision: 2,
      cacheKey: "ridge-curvature:2", publish: job => states.push(job.state), compute: () => 7 });
    expect(retry).toMatchObject({ state: "ready", value: 7 });
  });

  it("withholds a late result from an earlier source revision", async () => {
    const scheduler = new SurfaceAnalysisScheduler<number>();
    const oldStates: string[] = [];
    let releaseOld!: (value: number) => void;
    const oldCompute = new Promise<number>(resolve => { releaseOld = resolve; });
    const oldRun = scheduler.run({ requestId: "curvature:source-2", surfaceRevision: 2,
      cacheKey: "curvature:source-2", publish: job => oldStates.push(job.state),
      compute: () => oldCompute });
    const newRun = scheduler.run({ requestId: "curvature:source-3", surfaceRevision: 3,
      cacheKey: "curvature:source-3", publish: () => {}, compute: () => 73 });
    releaseOld(42);
    expect(await oldRun).toMatchObject({ state: "cancelled", value: null });
    expect(await newRun).toMatchObject({ state: "ready", value: 73 });
    expect(scheduler.getCached("curvature:source-2")).toBeNull();
    expect(scheduler.getCached("curvature:source-3")).toBe(73);
    expect(oldStates).toEqual(["queued", "running"]);
  });

  it("supersedes a pending same-revision job on a cache hit without publishing its late state", async () => {
    for (const fail of [false, true]) {
      const scheduler = new SurfaceAnalysisScheduler<number>();
      await scheduler.run({ requestId: "seed", surfaceRevision: 1, cacheKey: "A", compute: () => 10, publish: () => {} });
      const published: string[] = [];
      let finish!: () => void;
      const old = scheduler.run({ requestId: "old", surfaceRevision: 1, cacheKey: "B", publish: job => published.push(`old:${job.state}`),
        compute: () => new Promise<number>((resolve, reject) => { finish = () => fail ? reject(new Error("late failure")) : resolve(20); }) });
      const latest = await scheduler.run({ requestId: "latest", surfaceRevision: 1, cacheKey: "A", compute: () => 0,
        publish: job => published.push(`latest:${job.state}`) });
      finish();
      expect(await old).toMatchObject({ state: "cancelled", value: null });
      expect(latest).toMatchObject({ state: "cached", value: 10 });
      expect(published).toEqual(["old:queued", "old:running", "latest:cached"]);
      expect(scheduler.getCached("B")).toBeNull();
    }
  });

  it("bounds retained fields by bytes and evicts the least recently used entry", async () => {
    const scheduler = new SurfaceAnalysisScheduler<Float64Array>({ maxEntries: 2, maxBytes: 32 });
    const run = (key: string, size = 2) => scheduler.run({ requestId: key, surfaceRevision: 1, cacheKey: key, compute: () => new Float64Array(size), publish: () => {} });
    await run("A"); await run("B"); scheduler.getCached("A"); await run("C");
    expect(scheduler.getCached("B")).toBeNull();
    expect(scheduler.getCached("A")).not.toBeNull();
    expect((await run("large", 8)).value).toHaveLength(8);
    expect(scheduler.getCached("large")).toBeNull();
    scheduler.clearCache(); expect(scheduler.getCached("A")).toBeNull();
    const byteLimited = new SurfaceAnalysisScheduler<Float64Array>({ maxEntries: 8, maxBytes: 16 });
    for (const key of ["A", "B"]) await byteLimited.run({ requestId: key, surfaceRevision: 1, cacheKey: key, compute: () => new Float64Array(2), publish: () => {} });
    expect(byteLimited.getCached("A")).toBeNull();
    expect(byteLimited.getCached("B")).not.toBeNull();
  });

  it("counts each retained backing buffer once, including shared views", () => {
    const data = new Float64Array(16);
    const input = { data, view: data.subarray(4), other: new Uint8Array(3) };
    expect(surfaceAnalysisBufferBytes(input)).toBe(131);
  });

  it("keeps retained buffers bounded across 128 source generations and releases them on clear", async () => {
    const scheduler = new SurfaceAnalysisScheduler<Float64Array>({ maxEntries: 8, maxBytes: 64 * 1024 });
    for (let revision = 1; revision <= 128; revision++) {
      await scheduler.run({ requestId: `generation-${revision}`, surfaceRevision: revision, cacheKey: `source:${revision}`,
        compute: () => new Float64Array(2048), publish: () => {} });
      const stats = scheduler.getCacheStats();
      expect(stats.entryCount).toBeLessThanOrEqual(stats.maxEntries);
      expect(stats.bufferBytes).toBeLessThanOrEqual(stats.maxBytes);
    }
    expect(scheduler.getCacheStats()).toMatchObject({ entryCount: 4, bufferBytes: 65536 });
    scheduler.clearCache(); expect(scheduler.getCacheStats()).toMatchObject({ entryCount: 0, bufferBytes: 0 });
  });

  it("records reviewed performance budgets", () => {
    expect(createSurfacePerformanceReport([{ scenario: "pointProbe", durationMs: 40 }, { scenario: "moduleSwitch", durationMs: 300 }]).measurements.map((entry) => entry.withinBudget)).toEqual([true, false]);
  });
});
