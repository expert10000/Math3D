import { assertVolumeAnalysisMemory, type VolumeAnalysisInput, type VolumeAnalysisMessage, type VolumeWorkerPacket, type VolumeAnalysisRequest } from "./analysisWorker";

export const VOLUME_ANALYSIS_MEASURE = "volume-analysis:ready-to-render";
export const VOLUME_SCALAR_SUMMARY_MEASURE = "volume-analysis:summary-ready-to-render";
export type VolumeAnalysisOutcome =
  | { state: "complete"; packet: VolumeWorkerPacket; timing: { started: number; dispatched: number; received: number } }
  | { state: "cancelled" | "stale" | "failed"; message: string };
export type VolumeAnalysisHandle = { promise: Promise<VolumeAnalysisOutcome>; cancel: () => void };
export type VolumeAnalysisWorkerLike = {
  onmessage: ((event: MessageEvent<VolumeAnalysisMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  postMessage: (request: VolumeAnalysisRequest, transfer: Transferable[]) => void;
  terminate: () => void;
};
type Options = { isCurrent: () => boolean; onProgress?: (progress: number, phase: string) => void; timeoutMs?: number };
type Pending = { finish: (outcome: VolumeAnalysisOutcome) => void; worker: VolumeAnalysisWorkerLike | null };

/** One disposable worker per analysis: termination interrupts synchronous kernels. */
export class VolumeAnalysisWorkerClient {
  private pending: Pending | null = null;
  private sequence = 0;
  private disposed = false;
  private readonly factory: () => VolumeAnalysisWorkerLike;
  constructor(factory: () => VolumeAnalysisWorkerLike) { this.factory = factory; }

  run(input: VolumeAnalysisInput, options: Options): VolumeAnalysisHandle {
    const started = performance.now();
    this.cancel();
    const requestId = `volume-analysis-worker-${++this.sequence}`;
    let active!: Pending;
    const promise = new Promise<VolumeAnalysisOutcome>(resolve => {
      let timer: ReturnType<typeof setTimeout>;
      active = { worker: null, finish: outcome => {
        if (this.pending !== active) return;
        this.pending = null;
        clearTimeout(timer);
        if (active.worker) {
          active.worker.onmessage = null; active.worker.onerror = null; active.worker.onmessageerror = null;
          active.worker.terminate(); active.worker = null;
        }
        resolve(outcome);
      } };
      this.pending = active;
      timer = setTimeout(() => active.finish({ state: "failed", message: "Volume analysis timed out. Reduce sampling and retry." }), options.timeoutMs ?? 120_000);
      const current = () => {
        if (this.pending !== active) return false;
        if (!options.isCurrent()) { active.finish({ state: "stale", message: "Volume source or analysis settings changed. Result withheld." }); return false; }
        return true;
      };
      const start = async () => {
        try {
          if (this.disposed) throw new Error("Volume analysis worker is disposed.");
          if (!current()) return;
          assertVolumeAnalysisMemory(input);
          // Yield before allocation so busy/cancel controls can paint. Copy in
          // bounded chunks and transfer the copy; live source buffers stay intact.
          options.onProgress?.(0,"Preparing Volume analysis");
          await new Promise<void>(ready => setTimeout(ready,0));
          if (!current()) return;
          const source = input.grid.scalars;
          const scalars = source instanceof Float64Array ? new Float64Array(source.length) : new Float32Array(source.length);
          const chunk = 4 * 1024 * 1024 / source.BYTES_PER_ELEMENT;
          for (let offset = 0; offset < source.length; offset += chunk) {
            if (!current()) return;
            scalars.set(source.subarray(offset,Math.min(source.length,offset+chunk)),offset);
            await new Promise<void>(ready => setTimeout(ready,0));
          }
          if (!current()) return;
          const worker = this.factory(); active.worker = worker;
          let dispatched: number;
          worker.onmessage = event => {
            if (!current() || event.data.requestId !== requestId) return;
            const message = event.data;
            if (message.type === "progress") options.onProgress?.(message.progress,message.phase);
            else if (message.type === "result") {
              if (message.packet.scope !== (input.scope ?? "full")) {
                active.finish({ state: "failed", message: "Volume analysis returned the wrong result type." });
                return;
              }
              active.finish({
                state: "complete", packet: message.packet, timing: { started, dispatched, received: performance.now() },
              });
            }
            else active.finish({ state: "failed", message: message.message });
          };
          worker.onerror = event => { event.preventDefault?.(); active.finish({ state: "failed", message: event.message || "Volume analysis worker failed." }); };
          worker.onmessageerror = () => active.finish({ state: "failed", message: "Volume analysis worker response could not be read." });
          dispatched = performance.now();
          worker.postMessage({ requestId, input: { ...input, grid: { ...input.grid, scalars } } },[scalars.buffer]);
        } catch (error) { active.finish({ state: "failed", message: error instanceof Error ? error.message : String(error) }); }
      };
      void start();
    });
    return { promise, cancel: () => active.finish({ state: "cancelled", message: "Volume analysis cancelled." }) };
  }
  cancel() { this.pending?.finish({ state: "cancelled", message: "Volume analysis cancelled." }); }
  dispose() { this.disposed = true; this.cancel(); }
}

export const createBrowserVolumeAnalysisWorker = () => new VolumeAnalysisWorkerClient(() =>
  new Worker(new URL("../workers/volumeAnalysisWorker.ts",import.meta.url),{type:"module"}) as unknown as VolumeAnalysisWorkerLike);
