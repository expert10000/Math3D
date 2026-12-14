import type { MeshComponentCrossings } from "./meshComponentCrossings";

export type MeshComponentCrossingsRequest = {
  positions: Float32Array;
  indices: Uint32Array;
  first: Uint32Array;
  second: Uint32Array;
};
export type MeshCrossingWorkerRequest = MeshComponentCrossingsRequest |
  Pick<MeshComponentCrossingsRequest, "positions" | "indices"> & { faces: Uint32Array };
export type MeshComponentCrossingsReply =
  | { ok: true; result: MeshComponentCrossings }
  | { ok: false; message: string };

export function findMeshComponentCrossings(
  positions: Float32Array, indices: Uint32Array, first: Uint32Array, second: Uint32Array, signal: AbortSignal,
): Promise<MeshComponentCrossings> {
  return runCrossingWorker(positions, indices, first, second, signal);
}

export function findMeshComponentSelfCrossings(
  positions: Float32Array, indices: Uint32Array, faces: Uint32Array, signal: AbortSignal,
): Promise<MeshComponentCrossings> {
  return runCrossingWorker(positions, indices, faces, null, signal);
}

function runCrossingWorker(
  positions: Float32Array, indices: Uint32Array, first: Uint32Array, second: Uint32Array | null, signal: AbortSignal,
): Promise<MeshComponentCrossings> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL("../workers/meshComponentCrossingsWorker.ts", import.meta.url), { type: "module" });
    const close = () => {
      signal.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const fail = (error: unknown) => { close(); reject(error); };
    const onAbort = () => fail(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<MeshComponentCrossingsReply>) => {
      close();
      if (data.ok) resolve(data.result);
      else reject(new Error(data.message));
    };
    worker.onerror = event => {
      event.preventDefault();
      fail(new Error(event.message || "The crossings worker could not run."));
    };
    worker.onmessageerror = () => fail(new Error("Could not read the component crossing results."));
    try {
      const source = { positions: positions.slice(), indices: indices.slice() };
      const request = second
        ? { ...source, first: first.slice(), second: second.slice() }
        : { ...source, faces: first.slice() };
      worker.postMessage(request, Object.values(request).map(buffer => buffer.buffer));
    } catch (error) {
      fail(error);
    }
  });
}
