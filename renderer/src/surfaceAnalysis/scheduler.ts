import type { SurfaceAnalysisDomain, SurfaceAnalysisMethod, SurfaceRepresentation, SurfaceResultKind } from "./contracts";

export type SurfaceAnalysisExecutionState = "queued" | "running" | "progressive" | "cached" | "ready" | "stale" | "failed" | "cancelled";
export type SurfaceAnalysisTaskKind = "derivatives" | "metric-forms" | "curvature" | "principal-directions" | "curvature-lines" | "features" | "implicit-projection" | "geodesics" | "chart-distortion" | "tessellation";

export const SURFACE_ANALYSIS_DEPENDENCIES: Readonly<Record<SurfaceAnalysisTaskKind, readonly SurfaceAnalysisTaskKind[]>> = {
  derivatives: [],
  "metric-forms": ["derivatives"],
  curvature: ["metric-forms"],
  "principal-directions": ["curvature"],
  "curvature-lines": ["principal-directions"],
  features: ["principal-directions"],
  "implicit-projection": ["derivatives"],
  geodesics: ["metric-forms"],
  "chart-distortion": ["metric-forms"],
  tessellation: [],
};

export type SurfaceAnalysisCacheKeyInput = {
  surfaceId: string;
  surfaceRevision: number;
  representation: SurfaceRepresentation;
  domain: SurfaceAnalysisDomain | string;
  samplingResolution: number | readonly number[] | Readonly<Record<string, number | string | boolean | null>>;
  analysisKind: SurfaceResultKind | SurfaceAnalysisTaskKind;
  parameters: Readonly<Record<string, unknown>>;
  method: SurfaceAnalysisMethod | string;
  dependencyRevisions: Readonly<Record<string, number | string>>;
};

const stable = (value: unknown): unknown => {
  if (typeof value === "number") {
    if (Number.isNaN(value)) return "NaN";
    if (!Number.isFinite(value)) return value > 0 ? "+Infinity" : "-Infinity";
    if (Object.is(value, -0)) return "-0";
  }
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, entry]) => entry !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, stable(entry)]));
  return value;
};

export const createSurfaceAnalysisCacheKey = (input: SurfaceAnalysisCacheKeyInput): string => JSON.stringify(stable(input));

export const surfaceTaskDependencies = (task: SurfaceAnalysisTaskKind): readonly SurfaceAnalysisTaskKind[] => SURFACE_ANALYSIS_DEPENDENCIES[task];

export const shouldWorkerizeSurfaceAnalysis = (task: SurfaceAnalysisTaskKind, sampleCount: number): boolean => {
  const heavy = task === "curvature" || task === "features" || task === "implicit-projection" || task === "geodesics" || task === "chart-distortion" || task === "tessellation";
  return heavy && sampleCount >= 10_000;
};

export const SURFACE_ANALYSIS_PERFORMANCE_BUDGETS_MS = {
  interaction: 16,
  pointProbe: 50,
  samples10k: 500,
  samples100k: 4_000,
  overlayPublication: 100,
  cancellation: 100,
  moduleSwitch: 250,
  derivedMeshRegeneration: 2_000,
} as const;

export type SurfacePerformanceMeasurement = { scenario: keyof typeof SURFACE_ANALYSIS_PERFORMANCE_BUDGETS_MS; durationMs: number; sampleCount?: number; memoryBytes?: number | null };
export const createSurfacePerformanceReport = (measurements: readonly SurfacePerformanceMeasurement[]) => ({
  version: 1 as const,
  generatedAt: Date.now(),
  measurements: measurements.map((measurement) => ({ ...measurement, budgetMs: SURFACE_ANALYSIS_PERFORMANCE_BUDGETS_MS[measurement.scenario], withinBudget: measurement.durationMs <= SURFACE_ANALYSIS_PERFORMANCE_BUDGETS_MS[measurement.scenario] })),
});

export type SurfaceScheduledJob<T> = {
  requestId: string;
  surfaceRevision: number;
  cacheKey: string;
  state: SurfaceAnalysisExecutionState;
  progress: number | null;
  value: T | null;
  error: string | null;
};

/** Count retained typed-array backing stores once, including shared views. */
export function surfaceAnalysisBufferBytes(value: unknown): number {
  const seen = new Set<object>();
  const buffers = new Set<ArrayBufferLike>();
  const visit = (entry: unknown): void => {
    if (!entry || typeof entry !== "object" || seen.has(entry)) return;
    seen.add(entry);
    if (ArrayBuffer.isView(entry)) { buffers.add(entry.buffer); return; }
    if (entry instanceof ArrayBuffer) { buffers.add(entry); return; }
    for (const child of Object.values(entry)) visit(child);
  };
  visit(value);
  return [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0);
}

/** Revision-safe publication and bounded LRU retention, independent of browser Worker globals. */
export class SurfaceAnalysisScheduler<T> {
  private readonly cache = new Map<string, { value: T; bytes: number }>();
  private cacheBytes = 0;
  private generation = 0;
  private active: { generation: number; controller: AbortController } | null = null;
  private readonly maxEntries: number;
  private readonly maxBytes: number;

  constructor(options: { maxEntries?: number; maxBytes?: number } = {}) {
    this.maxEntries = options.maxEntries ?? 8;
    this.maxBytes = options.maxBytes ?? 64 * 1024 * 1024;
    if (!Number.isSafeInteger(this.maxEntries) || this.maxEntries < 0 ||
        !Number.isFinite(this.maxBytes) || this.maxBytes < 0) throw new RangeError("Invalid Surface cache limits.");
  }

  getCached(cacheKey: string): T | null {
    const entry = this.cache.get(cacheKey);
    if (!entry) return null;
    this.cache.delete(cacheKey); this.cache.set(cacheKey, entry);
    return entry.value;
  }
  clearCache(): void { this.cache.clear(); this.cacheBytes = 0; }
  getCacheStats(): Readonly<{ entryCount: number; bufferBytes: number; maxEntries: number; maxBytes: number }> {
    return { entryCount: this.cache.size, bufferBytes: this.cacheBytes, maxEntries: this.maxEntries, maxBytes: this.maxBytes };
  }
  cancel(): void { const active = this.active; this.active = null; active?.controller.abort(); }

  private retain(cacheKey: string, value: T): void {
    const bytes = surfaceAnalysisBufferBytes(value);
    if (!this.maxEntries || bytes > this.maxBytes) return;
    const previous = this.cache.get(cacheKey);
    if (previous) { this.cacheBytes -= previous.bytes; this.cache.delete(cacheKey); }
    this.cache.set(cacheKey, { value, bytes }); this.cacheBytes += bytes;
    while (this.cache.size > this.maxEntries || this.cacheBytes > this.maxBytes) {
      const oldest = this.cache.keys().next().value!;
      this.cacheBytes -= this.cache.get(oldest)!.bytes; this.cache.delete(oldest);
    }
  }

  async run(args: {
    requestId: string;
    surfaceRevision: number;
    cacheKey: string;
    compute: (signal: AbortSignal, publishProgress: (progress: number) => void) => Promise<T> | T;
    publish: (job: SurfaceScheduledJob<T>) => void;
  }): Promise<SurfaceScheduledJob<T>> {
    // Advance before aborting: synchronous abort callbacks also belong to the old generation.
    const generation = ++this.generation;
    this.cancel();
    const job = (state: SurfaceAnalysisExecutionState, progress: number | null, value: T | null, error: string | null): SurfaceScheduledJob<T> =>
      ({ requestId: args.requestId, surfaceRevision: args.surfaceRevision, cacheKey: args.cacheKey, state, progress, value, error });
    const publish = (result: SurfaceScheduledJob<T>) => { if (generation === this.generation) args.publish(result); return result; };
    if (this.cache.has(args.cacheKey)) return publish(job("cached", 1, this.getCached(args.cacheKey), null));
    const controller = new AbortController();
    this.active = { generation, controller };
    publish(job("queued", 0, null, null)); publish(job("running", 0, null, null));
    try {
      const value = await args.compute(controller.signal, (progress) => {
        if (!controller.signal.aborted) publish(job("progressive", Math.max(0, Math.min(1, progress)), null, null));
      });
      if (controller.signal.aborted) return publish(job("cancelled", null, null, "Cancelled."));
      if (generation !== this.generation) return job("stale", null, null, "A newer Surface request superseded this result.");
      this.retain(args.cacheKey, value); this.active = null;
      return publish(job("ready", 1, value, null));
    } catch (error) {
      if (this.active?.generation === generation) this.active = null;
      const cancelled = controller.signal.aborted;
      return publish(job(cancelled ? "cancelled" : "failed", null, null,
        cancelled ? "Cancelled." : error instanceof Error ? error.message : String(error)));
    }
  }
}
