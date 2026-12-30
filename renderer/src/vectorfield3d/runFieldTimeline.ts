import type { timelineRows } from "./fieldTimelineModel";

type Rows = ReturnType<typeof timelineRows>;

/** Run the temporal reduction on the bounded scientific worker already used by the viewer. */
export function runFieldTimeline(timeline: Parameters<typeof timelineRows>, signal: AbortSignal): Promise<Rows> {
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
    worker.onmessage = ({ data }: MessageEvent<{ ok: true; result: Rows } | { ok: false; error: string }>) => {
      dispose();
      if (data.ok) resolve(data.result);
      else reject(new Error(data.error));
    };
    worker.onerror = event => fail(new Error(event.message || "Temporal worker failed."));
    worker.onmessageerror = () => fail(new Error("Cannot read the temporal worker result."));
    try { worker.postMessage({ timeline }); }
    catch (error) { fail(error); }
  });
}
