import type { MeshFaceComponents } from "./meshFaceComponents";

export type MeshFaceComponentRequest = { indices: Uint32Array; vertexCount: number };
export type MeshFaceComponentReply = { ok: true; result: MeshFaceComponents } | { ok: false; message: string };

export function findMeshFaceComponents(indices: Uint32Array, vertexCount: number, signal: AbortSignal): Promise<MeshFaceComponents> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL("../workers/meshFaceComponentWorker.ts", import.meta.url), { type: "module" });
    const close = () => {
      signal.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const fail = (error: unknown) => { close(); reject(error); };
    const onAbort = () => fail(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<MeshFaceComponentReply>) => {
      close();
      if (data.ok) resolve(data.result);
      else reject(new Error(data.message));
    };
    worker.onerror = event => {
      event.preventDefault();
      fail(new Error(event.message || "The component worker could not run."));
    };
    worker.onmessageerror = () => fail(new Error("Could not read the component results."));
    try {
      const copy = indices.slice();
      const request: MeshFaceComponentRequest = { indices: copy, vertexCount };
      worker.postMessage(request, [copy.buffer]);
    } catch (error) {
      fail(error);
    }
  });
}
