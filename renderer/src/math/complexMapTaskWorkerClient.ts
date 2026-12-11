import type { ComplexMapTask, ComplexMapTaskResult } from './complexMapTasks';
import { COMPLEX_MAP_TASK_VERSION, validComplexMapTaskResult, type ComplexMapTaskRequest } from '../workers/complexMapTaskProtocol';

export type ComplexMapTaskPort = Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'postMessage' | 'terminate'>;

/** Each slot owns one interruptible calculation. Inputs and outputs are data, never evaluators. */
export class ComplexMapTaskWorkerClient {
  private sequence = 0;
  private active: { cancel: () => void } | null = null;
  private options: { createWorker?: () => ComplexMapTaskPort; timeoutMs?: number };
  constructor(options: { createWorker?: () => ComplexMapTaskPort; timeoutMs?: number } = {}) { this.options = options; }
  cancel() { this.active?.cancel(); }
  dispose() { this.cancel(); }
  run<T extends ComplexMapTask>(task: T): Promise<ComplexMapTaskResult<T['kind']>> {
    this.cancel();
    const requestId = ++this.sequence, key = `${task.kind}:${requestId}`;
    return new Promise((resolve, reject) => {
      let worker: ComplexMapTaskPort | undefined, timer: ReturnType<typeof setTimeout> | undefined, settled = false;
      const cleanup = () => {
        if (timer !== undefined) clearTimeout(timer);
        if (worker) { worker.onmessage = null; worker.onerror = null; worker.onmessageerror = null; worker.terminate(); }
        if (this.active === job) this.active = null;
      };
      const fail = (error: unknown) => {
        if (settled) return;
        settled = true; cleanup(); reject(error instanceof Error || error instanceof DOMException ? error : new Error(String(error)));
      };
      const job = { cancel: () => fail(new DOMException('Complex calculation cancelled.', 'AbortError')) };
      this.active = job;
      try {
        worker = this.options.createWorker?.() ?? new Worker(new URL('../workers/complexMapTaskWorker.ts', import.meta.url), { type: 'module' });
        if (settled) { worker.terminate(); return; }
        worker.onmessage = event => {
          if (settled || this.active !== job) return;
          const message = event.data;
          if (!message || message.requestId !== requestId || message.key !== key) return;
          if (message.version !== COMPLEX_MAP_TASK_VERSION) { fail(new Error('Complex calculation worker version mismatch. Retry or reload.')); return; }
          if (message.type === 'error') { fail(new Error(typeof message.error === 'string' ? message.error : 'Complex calculation failed.')); return; }
          if (message.type !== 'result' || message.kind !== task.kind || !validComplexMapTaskResult(task.kind, message.result)) { fail(new Error('Invalid Complex calculation response.')); return; }
          if (task.kind === 'colors' && message.result.colors.length !== task.uvs.length / 2 * 3) { fail(new Error('Complex colors do not match the mesh vertices.')); return; }
          if (task.kind === 'snapshot-slice' && (message.result.imaginary !== task.imaginary || message.result.slices.length !== task.sources.length)) {
            fail(new Error('Complex slice evidence does not match the requested coordinate and snapshots.')); return;
          }
          settled = true; cleanup(); resolve(message.result);
        };
        worker.onerror = event => fail(new Error(event.message || 'Complex calculation worker could not run.'));
        worker.onmessageerror = () => fail(new Error('Complex calculation response could not be decoded.'));
        timer = setTimeout(() => { const error = new Error('Complex calculation timed out. Retry with a smaller calculation.'); error.name = 'TimeoutError'; fail(error); }, this.options.timeoutMs ?? 30_000);
        worker.postMessage({ version: COMPLEX_MAP_TASK_VERSION, requestId, key, task } satisfies ComplexMapTaskRequest);
      } catch (error) { fail(error); }
    });
  }
}
