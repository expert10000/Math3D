import type { MeshCapIntersectionCheck, MeshComponentCrossings, MeshComponentIntersectionResult } from "./meshComponentCrossings";

export type MeshComponentCrossingsRequest = {
  positions: Float32Array;
  indices: Uint32Array;
  first: Uint32Array;
  second: Uint32Array;
};
export type MeshCrossingWorkerRequest = (MeshComponentCrossingsRequest & { checkCoplanarArea?: true }) |
  Pick<MeshComponentCrossingsRequest, "positions" | "indices"> & { faces: Uint32Array; checkCoplanarOverlaps?: true };
export type MeshComponentCrossingsReply =
  | { ok: true; result: MeshComponentIntersectionResult | MeshCapIntersectionCheck }
  | { ok: false; message: string };

export async function findMeshComponentCrossings(
  positions: Float32Array, indices: Uint32Array, first: Uint32Array, second: Uint32Array, signal: AbortSignal,
): Promise<MeshComponentCrossings> {
  const result = await runCrossingWorker({ positions, indices, first, second }, signal);
  if ("kind" in result) throw new Error("The worker did not return proper crossings.");
  return result;
}

export async function findMeshComponentSelfIntersections(
  positions: Float32Array, indices: Uint32Array, faces: Uint32Array, signal: AbortSignal, checkCoplanarOverlaps?: true,
): Promise<MeshComponentIntersectionResult> {
  const result = await runCrossingWorker({ positions, indices, faces, checkCoplanarOverlaps }, signal);
  if (("kind" in result) !== !!checkCoplanarOverlaps) throw new Error("The worker returned a different component check.");
  return result;
}

export async function findMeshCapIntersections(request: MeshComponentCrossingsRequest, signal: AbortSignal): Promise<MeshCapIntersectionCheck> {
  const result = await runCrossingWorker({ ...request, checkCoplanarArea: true }, signal);
  if (!("coplanarOverlap" in result)) throw new Error("The cap intersection check did not include coplanar overlap.");
  return result;
}

function runCrossingWorker(
  request: MeshCrossingWorkerRequest, signal: AbortSignal,
): Promise<MeshComponentIntersectionResult | MeshCapIntersectionCheck> {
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
      const positions = request.positions.slice(), indices = request.indices.slice();
      if ("faces" in request) {
        const faces = request.faces.slice();
        worker.postMessage({ ...request, positions, indices, faces }, [positions.buffer, indices.buffer, faces.buffer]);
      } else {
        const first = request.first.slice(), second = request.second.slice();
        worker.postMessage({ ...request, positions, indices, first, second }, [positions.buffer, indices.buffer, first.buffer, second.buffer]);
      }
    } catch (error) {
      fail(error);
    }
  });
}
