import {
  VOLUME_MEMORY_LIMITS,
  VolumeJobCache,
  volumeJobMemoryPlan,
  volumeJobCacheKey,
  type VolumeJobArtifact,
  type VolumeJobFailure,
  type VolumeJobLifecycle,
  type VolumeJobProgress,
  type VolumeJobRequest,
  type VolumeWorkerInbound,
  type VolumeWorkerOutbound,
} from "./computation";

export type VolumeWorkerLike = {
  postMessage: (message: VolumeWorkerInbound, transfer?: Transferable[]) => void;
  addEventListener: (type: "message", listener: (event: MessageEvent<VolumeWorkerOutbound>) => void) => void;
  removeEventListener: (type: "message", listener: (event: MessageEvent<VolumeWorkerOutbound>) => void) => void;
  onerror?: ((event: ErrorEvent) => void) | null;
  onmessageerror?: ((event: MessageEvent) => void) | null;
  terminate: () => void;
};

export type VolumeRevisionSnapshot = { volumeRevision: number; sampledGridRevision: number };
export type VolumeWorkerSubmitOptions = {
  timeoutMs?: number;
  deadlineAt?: number;
  source?: { cacheKey: string; isCurrent: () => boolean };
  onProgress?: (progress: VolumeJobProgress) => void;
  onLifecycle?: (state: VolumeJobLifecycle) => void;
  onWorkerState?: (state: "dispatched" | "stopped") => void;
};
export type VolumeWorkerHandle = { requestId: string; promise: Promise<VolumeJobArtifact>; cancel: () => void };
type Transport = {
  worker: VolumeWorkerLike;
  dispose: () => void;
};
type Pending = {
  request: VolumeJobRequest;
  operationKey: string;
  cacheKey: string;
  cacheStorageKey: string;
  dedicated: boolean;
  transport: Transport | null;
  deadlineAt: number;
  timer: ReturnType<typeof setTimeout>;
  options: VolumeWorkerSubmitOptions;
  resolve: (artifact: VolumeJobArtifact) => void;
};

const failureArtifact = (request: VolumeJobRequest, cacheKey: string, state: "cancelled" | "stale" | "failed", failure: VolumeJobFailure): VolumeJobArtifact => ({
  artifactId: `${request.requestId}:${state}`,
  cacheKey,
  state,
  operation: request.operation,
  volumeId: request.volumeId,
  volumeRevision: request.volumeRevision,
  sampledGridRevision: request.sampledGridRevision,
  output: {},
  profile: { wallTimeMs: 0, peakWorkingSetBytes: 0, transferredBytes: 0, cacheHit: false, backend: request.backend },
  warnings: [failure.message],
  failure,
  createdAt: Date.now(),
});

export class VolumeWorkerCoordinator {
  private sharedTransport: Transport | null = null;
  private readonly pending = new Map<string, Pending>();
  // Keep cache keys, not a second set of potentially large output arrays.
  private readonly lastValidByOperation = new Map<string, string>();
  readonly cache: VolumeJobCache;
  private readonly workerFactory: () => VolumeWorkerLike;
  private readonly currentRevision: (volumeId: string) => VolumeRevisionSnapshot | null;
  private readonly idleTimeoutMs: number;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(
    workerFactory: () => VolumeWorkerLike,
    cache = new VolumeJobCache(),
    currentRevision: (volumeId: string) => VolumeRevisionSnapshot | null = () => null,
    idleTimeoutMs = 15_000,
  ) {
    this.workerFactory = workerFactory;
    this.cache = cache;
    this.currentRevision = currentRevision;
    this.idleTimeoutMs = idleTimeoutMs;
  }

  submit(request: VolumeJobRequest, options: VolumeWorkerSubmitOptions = {}): VolumeWorkerHandle {
    if (this.disposed) throw new Error("Volume worker coordinator is disposed.");
    const { requestId, scalars, meshPositions, meshIndices, ...cacheInput } = request;
    if (this.pending.has(requestId)) throw new Error(`Volume worker request ${requestId} is already active.`);
    const scope = options.source?.cacheKey;
    const cacheKey = volumeJobCacheKey(cacheInput);
    const cacheStorageKey = scope ? `${scope}:${cacheKey}` : cacheKey;
    const reject = (state: "failed" | "stale", failure: VolumeJobFailure): VolumeWorkerHandle => {
      options.onLifecycle?.(state);
      return { requestId, promise: Promise.resolve(failureArtifact(request, cacheKey, state, failure)), cancel: () => undefined };
    };
    if (!this.isCurrent(request, options)) {
      return reject("stale", { code: "STALE_REVISION", message: "Volume source changed before this worker request was admitted.", retryable: true });
    }
    const timeoutMs = options.timeoutMs ?? VOLUME_MEMORY_LIMITS.defaultTimeoutMs;
    const deadlineAt = options.deadlineAt ?? Date.now() + timeoutMs;
    if (Date.now() >= deadlineAt) {
      return reject("failed", { code: "TIMEOUT", message: "Volume worker deadline was exceeded.", retryable: true });
    }
    const memory = volumeJobMemoryPlan(request);
    if (memory.level === "rejected") {
      return reject("failed", { code: "MEMORY_LIMIT", message: memory.message, retryable: false });
    }
    const operationKey = `${request.volumeId}:${request.operation}`;
    for (const active of this.pending.values()) {
      if (active.operationKey === operationKey) this.cancel(active.request.requestId);
    }
    const cached = this.cache.get(cacheStorageKey);
    if (cached) {
      this.lastValidByOperation.set(operationKey, cacheStorageKey);
      options.onLifecycle?.("complete");
      return { requestId, promise: Promise.resolve(cached), cancel: () => undefined };
    }

    this.clearIdleTimer();
    let resolve!: Pending["resolve"];
    const promise = new Promise<VolumeJobArtifact>((settle) => { resolve = settle; });
    const timer = setTimeout(() => this.timeOut(active), Math.max(0, deadlineAt - Date.now()));
    const active: Pending = {
      request, operationKey, cacheKey, cacheStorageKey, deadlineAt, timer, options, resolve,
      // Marching cubes is synchronous inside the worker. A worker owned by one
      // extraction can be interrupted without terminating another operation.
      dedicated: request.operation === "marchingCubes",
      transport: null,
    };
    this.pending.set(requestId, active);
    options.onLifecycle?.("queued");
    if (this.pending.get(requestId) !== active) return { requestId, promise, cancel: () => undefined };
    try {
      active.transport = active.dedicated ? this.openTransport() : this.sharedTransport ??= this.openTransport();
      const scalarCopy = scalars.slice();
      const positionCopy = meshPositions && new Float32Array(meshPositions);
      const indexCopy = meshIndices && new Uint32Array(meshIndices);
      const transfer: Transferable[] = [scalarCopy.buffer];
      if (positionCopy) transfer.push(positionCopy.buffer);
      if (indexCopy) transfer.push(indexCopy.buffer);
      active.transport.worker.postMessage({
        type: "run", request: { ...request, scalars: scalarCopy, meshPositions: positionCopy, meshIndices: indexCopy },
      }, transfer);
      if (this.pending.get(requestId) === active) {
        if (active.dedicated) options.onWorkerState?.("dispatched");
        options.onLifecycle?.("running");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (active.transport) this.failTransport(active.transport, message);
      else this.finishFailure(active, "failed", { code: "WORKER_FAILURE", message, retryable: true });
    }
    return { requestId, promise, cancel: () => this.cancelPending(active) };
  }

  cancel(requestId: string): void {
    const active = this.pending.get(requestId);
    if (active) this.cancelPending(active);
  }

  invalidateStaleExtractions(): void {
    for (const active of this.pending.values()) {
      if (active.dedicated && !this.isCurrent(active.request, active.options)) this.rejectStale(active);
    }
  }

  getLastValid(volumeId: string, operation: VolumeJobRequest["operation"]): VolumeJobArtifact | null {
    const key = this.lastValidByOperation.get(`${volumeId}:${operation}`);
    return key ? this.cache.peek(key) : null;
  }

  diagnostics() {
    return { activeJobs: this.pending.size, cache: this.cache.summary(),
      backend: this.sharedTransport || [...this.pending.values()].some((job) => job.transport) ? "native-worker" as const : "idle" as const };
  }

  dispose(): void {
    this.disposed = true;
    for (const active of this.pending.values()) this.cancelPending(active);
    this.closeSharedTransport();
    this.cache.clear();
    this.lastValidByOperation.clear();
  }

  private isCurrent(request: VolumeJobRequest, options: VolumeWorkerSubmitOptions): boolean {
    const revision = this.currentRevision(request.volumeId);
    return (!revision || (revision.volumeRevision === request.volumeRevision && revision.sampledGridRevision === request.sampledGridRevision))
      && (options.source?.isCurrent() ?? true);
  }

  private cancelPending(active: Pending): void {
    this.finishFailure(active, "cancelled", { code: "CANCELLED", message: "Volume worker request cancelled.", retryable: true }, true);
  }

  private timeOut(active: Pending): void {
    this.finishFailure(active, "failed", { code: "TIMEOUT", message: "Volume worker deadline was exceeded.", retryable: true }, true);
  }

  private rejectStale(active: Pending): void {
    this.finishFailure(active, "stale", { code: "STALE_REVISION", message: "Volume source changed before the worker result could publish.", retryable: true }, true);
  }

  private detach(active: Pending): boolean {
    if (this.pending.get(active.request.requestId) !== active) return false;
    this.pending.delete(active.request.requestId);
    clearTimeout(active.timer);
    if (active.dedicated && active.transport) {
      active.transport.dispose();
      active.options.onWorkerState?.("stopped");
    }
    this.scheduleIdleTermination();
    return true;
  }

  private finishFailure(active: Pending, state: "cancelled" | "stale" | "failed", failure: VolumeJobFailure, interrupt = false): void {
    if (!this.detach(active)) return;
    if (interrupt && !active.dedicated && active.transport) {
      try { active.transport.worker.postMessage({ type: "cancel", requestId: active.request.requestId }); }
      catch { this.failTransport(active.transport, "Volume worker failed during cancellation."); }
    }
    active.resolve(failureArtifact(active.request, active.cacheKey, state, failure));
    active.options.onLifecycle?.(state);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private scheduleIdleTermination(): void {
    if (this.pending.size || !this.sharedTransport || this.disposed) return;
    this.clearIdleTimer();
    this.idleTimer = setTimeout(() => this.closeSharedTransport(), this.idleTimeoutMs);
  }

  private closeSharedTransport(): void {
    this.clearIdleTimer();
    const transport = this.sharedTransport;
    this.sharedTransport = null;
    transport?.dispose();
  }

  private openTransport(): Transport {
    const worker = this.workerFactory();
    const listener = (event: MessageEvent<VolumeWorkerOutbound>) => this.receive(transport, event.data);
    let disposed = false;
    const transport: Transport = {
      worker,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        worker.removeEventListener("message", listener);
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
      },
    };
    worker.addEventListener("message", listener);
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault?.();
      this.failTransport(transport, event.message || "Volume worker exited unexpectedly.");
    };
    worker.onmessageerror = () => this.failTransport(transport, "Volume worker response could not be read.");
    return transport;
  }

  private failTransport(transport: Transport, message: string): void {
    if (transport === this.sharedTransport) this.closeSharedTransport();
    for (const active of this.pending.values()) {
      if (active.transport === transport) this.finishFailure(active, "failed", { code: "WORKER_FAILURE", message, retryable: true });
    }
  }

  private receive(transport: Transport, message: VolumeWorkerOutbound): void {
    const active = this.pending.get(message.requestId);
    if (!active || active.transport !== transport) return;
    if (!this.isCurrent(active.request, active.options) || active.request.volumeRevision !== message.volumeRevision ||
        active.request.sampledGridRevision !== message.sampledGridRevision) {
      this.rejectStale(active);
      return;
    }
    if (Date.now() >= active.deadlineAt) {
      this.timeOut(active);
      return;
    }
    if (message.type === "progress") {
      active.options.onLifecycle?.("progressive");
      active.options.onProgress?.(message);
      return;
    }
    if (message.type === "error") {
      this.finishFailure(active, message.code === "CANCELLED" ? "cancelled" : "failed",
        { code: message.code, message: message.message, retryable: message.retryable });
      return;
    }
    this.detach(active);
    const artifact: VolumeJobArtifact = {
      artifactId: `${active.cacheKey}:${message.requestId}`,
      cacheKey: active.cacheKey,
      state: "complete",
      operation: active.request.operation,
      volumeId: active.request.volumeId,
      volumeRevision: active.request.volumeRevision,
      sampledGridRevision: active.request.sampledGridRevision,
      output: message.output,
      profile: {
        wallTimeMs: message.wallTimeMs,
        peakWorkingSetBytes: message.peakWorkingSetBytes,
        transferredBytes: active.request.scalars.byteLength + Object.values(message.output).reduce((sum, value) => ArrayBuffer.isView(value) ? sum + value.byteLength : sum, 0),
        cacheHit: false,
        backend: active.request.backend,
      },
      warnings: [...message.warnings],
      createdAt: Date.now(),
    };
    this.cache.set(active.cacheStorageKey, artifact);
    if (this.cache.peek(active.cacheStorageKey)) this.lastValidByOperation.set(active.operationKey, active.cacheStorageKey);
    else this.lastValidByOperation.delete(active.operationKey);
    active.resolve(artifact);
    active.options.onLifecycle?.("complete");
  }
}

export const createBrowserVolumeWorkerCoordinator = (currentRevision?: (volumeId: string) => VolumeRevisionSnapshot | null) =>
  new VolumeWorkerCoordinator(
    () => new Worker(new URL("../workers/volumeComputationWorker.ts", import.meta.url), { type: "module" }) as unknown as VolumeWorkerLike,
    new VolumeJobCache(),
    currentRevision,
  );
