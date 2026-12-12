import type { MeshFaceComponents } from "./meshFaceComponents";
import type { MeshShellVolume } from "./meshShellVolumes";

export type MeshFaceComponentRequest = { indices: Uint32Array; positions: Float32Array };
export type MeshFaceComponentInspection = { groups: MeshFaceComponents; volumes: MeshShellVolume[] };
export type MeshFaceComponentReply = { ok: true; result: MeshFaceComponentInspection } | { ok: false; message: string };

export function findMeshFaceComponents(
  indices: Uint32Array, positions: Float32Array, signal: AbortSignal,
): Promise<MeshFaceComponentInspection> {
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
      const indexCopy = indices.slice(), positionCopy = positions.slice();
      const request: MeshFaceComponentRequest = { indices: indexCopy, positions: positionCopy };
      worker.postMessage(request, [indexCopy.buffer, positionCopy.buffer]);
    } catch (error) {
      fail(error);
    }
  });
}
