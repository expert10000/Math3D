import {
  complexMapAnalysisKey, complexMapAnalysisSource, restoreComplexMapAnalysis,
  type ComplexMapAnalysis, type ComplexMapAnalysisData,
} from './complexMapAnalysis';
import type { ComplexMapSweepSpec } from './complexMapSweep';
import { COMPLEX_MAP_SOURCE_ANALYSIS_VERSION, type ComplexMapAnalysisRequest } from '../workers/complexMapAnalysisProtocol';

export type ComplexMapAnalysisWorkerPort = Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'postMessage' | 'terminate'>;
const record = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const point = (value: unknown) => record(value) && Number.isFinite(value.re) && Number.isFinite(value.im);
function validData(value: unknown): value is ComplexMapAnalysisData {
  if (!record(value) || !record(value.source) || !record(value.features)) return false;
  const f = value.features;
  return Array.isArray(value.critical) && value.critical.every(p => record(p) && point(p.z) && point(p.w)) &&
    Array.isArray(value.discriminant) && value.discriminant.every(p => record(p) && point(p.z) && point(p.w) && Number.isFinite(p.residual)) &&
    Array.isArray(f.points) && f.points.every(p => record(p) && ['zero', 'pole', 'branch'].includes(p.kind) && point(p.z) && typeof p.evidence === 'string') &&
    Array.isArray(f.cuts) && f.cuts.every(path => Array.isArray(path) && path.every(point)) &&
    Array.isArray(f.notes) && f.notes.every(note => typeof note === 'string');
}

/** One replaceable worker and one completed source. Replacing work interrupts synchronous solvers. */
export class ComplexMapAnalysisWorkerClient {
  private sequence = 0;
  private active: { cancel: () => void } | null = null;
  private completed: { key: string; value: ComplexMapAnalysis } | null = null;
  private createWorker: () => ComplexMapAnalysisWorkerPort;
  private timeoutMs: number;

  constructor(options: { createWorker?: () => ComplexMapAnalysisWorkerPort; timeoutMs?: number } = {}) {
    this.createWorker = options.createWorker ?? (() => new Worker(new URL('../workers/complexMapAnalysisWorker.ts', import.meta.url), { type: 'module' }));
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  cancel() { this.active?.cancel(); }
  clear() { this.cancel(); this.completed = null; }
  dispose() { this.clear(); }

  run(spec: ComplexMapSweepSpec): Promise<ComplexMapAnalysis> {
    this.cancel();
    const sourceKey = complexMapAnalysisKey(spec);
    if (this.completed?.key === sourceKey) return Promise.resolve(this.completed.value);
    const requestId = ++this.sequence;
    const source = complexMapAnalysisSource(spec);
    return new Promise((resolve, reject) => {
      let worker: ComplexMapAnalysisWorkerPort | undefined, timer: ReturnType<typeof setTimeout> | undefined, settled = false;
      const job = { cancel: () => fail(new DOMException('Complex source analysis cancelled.', 'AbortError')) };
      const cleanup = () => {
        if (timer !== undefined) clearTimeout(timer);
        if (worker) {
          worker.onmessage = null; worker.onerror = null; worker.onmessageerror = null;
          worker.terminate();
        }
        if (this.active === job) this.active = null;
      };
      const fail = (error: unknown) => {
        if (settled) return;
        settled = true; cleanup(); reject(error instanceof Error || error instanceof DOMException ? error : new Error(String(error)));
      };
      this.active = job;
      try {
        worker = this.createWorker();
        // Cancellation can happen during worker construction (for example while a view is disposed).
        if (settled) { worker.terminate(); return; }
        worker.onmessage = event => {
          if (settled || this.active !== job) return;
          const message: unknown = event.data;
          if (!record(message) || message.requestId !== requestId || message.sourceKey !== sourceKey) return;
          try {
            if (message.version !== COMPLEX_MAP_SOURCE_ANALYSIS_VERSION) throw new Error('Complex source analysis worker version does not match. Reload or retry.');
            if (message.type === 'source-error') throw new Error(typeof message.error === 'string' ? message.error : 'Complex source analysis failed.');
            if (message.type !== 'source-result' || !validData(message.result) || complexMapAnalysisKey(message.result.source) !== sourceKey) throw new Error('Complex source analysis returned an invalid result.');
            const value = restoreComplexMapAnalysis(message.result, requestId);
            settled = true; cleanup();
            this.completed = { key: sourceKey, value };
            resolve(value);
          } catch (error) { fail(error); }
        };
        worker.onerror = event => fail(new Error(event.message || 'Complex source analysis could not run.'));
        worker.onmessageerror = () => fail(new Error('Complex source analysis response could not be decoded.'));
        timer = setTimeout(() => {
          const error = new Error('Complex source analysis timed out. Retry or simplify the function.');
          error.name = 'TimeoutError'; fail(error);
        }, this.timeoutMs);
        const request: ComplexMapAnalysisRequest = { type: 'analyze-source', requestId, sourceKey, version: COMPLEX_MAP_SOURCE_ANALYSIS_VERSION, source };
        worker.postMessage(request);
      } catch (error) { fail(error); }
    });
  }
}
