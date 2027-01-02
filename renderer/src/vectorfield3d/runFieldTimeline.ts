import type { timelineRows } from "./fieldTimelineModel";

type Rows = ReturnType<typeof timelineRows>;

/** Run the temporal reduction on the bounded scientific worker already used by the viewer. */
export function runFieldTimeline(timeline: Parameters<typeof timelineRows>, signal: AbortSignal): Promise<Rows> {
  return runScientificReduction<Rows>({ timeline }, signal);
}

export function runScientificReduction<T>(request: {timeline: Parameters<typeof timelineRows>} |
  {differenceSurface: import("./fieldDifferenceSurface").DifferenceSurfaceInput} |
  {integral: import("./bundleIntegralReport").BundleIntegralRequest} |
  {multipleSurfaces: import("./fieldMultipleSurfaces").FieldMultipleSurfacesInput} |
  {vortexCandidates: Parameters<typeof import("./fieldVortexCores").extractFieldVortexCandidates>} |
  {ensemble: Parameters<typeof import("./fieldEnsemble").calculateFieldEnsemble>}, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const worker = new Worker(new URL("./isosurfaceWorker.ts", import.meta.url), { type: "module" });
    const dispose = () => {
      signal.removeEventListener("abort", cancel);
      worker.terminate();
    };
    const cancel = () => { dispose(); reject(signal.reason); };
    const fail = (error: unknown) => { dispose(); reject(error); };
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<{ ok: true; result: T } | { ok: false; error: string }>) => {
      dispose();
      if (data.ok) resolve(data.result);
      else reject(new Error(data.error));
    };
    worker.onerror = event => fail(new Error(event.message || "Scientific worker failed."));
    worker.onmessageerror = () => fail(new Error("Cannot read the scientific worker result."));
    try { worker.postMessage(request); }
    catch (error) { fail(error); }
  });
}
