import type { MeshTopologyInterpretations } from "./meshTopologyInterpretation";
import type { MeshTopologyInput, MeshTopologyInspectorDetails, MeshTopologyNonManifoldEdge } from "./topologyInspector";

export type MeshTopologyComparisonCounts = Pick<MeshTopologyInspectorDetails,
  "vertexCount" | "faceCount" | "edgeCount" | "boundaryEdgeCount" |
  "nonManifoldEdgeCount" | "nonManifoldVertexCount" | "connectedComponentCount" |
  "manifold" | "closed" | "watertight">;

export type MeshTopologyComparisonSummary = MeshTopologyComparisonCounts & { boundaryLoopCount: number };

export type MeshTopologyComparison = Pick<MeshTopologyInterpretations,
  "method" | "tolerance" | "mergedVertexCount" | "collapsedFaceCount"> & {
  indexedSource: MeshTopologyComparisonSummary;
  spatialWeld: MeshTopologyComparisonSummary;
  indexedNonManifoldEdges: readonly MeshTopologyNonManifoldEdge[];
};

export type MeshTopologyComparisonRequest = MeshTopologyInput & { tolerance: number; inspectIndexedEdges: boolean };
export type MeshTopologyComparisonReply = { ok: true; comparison: MeshTopologyComparison } | { ok: false; error: string };

export function compareMeshTopologyInWorker(
  mesh: MeshTopologyInput,
  tolerance: number,
  signal: AbortSignal,
  inspectIndexedEdges = false,
): Promise<MeshTopologyComparison> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL("../workers/meshTopologyComparisonWorker.ts", import.meta.url), { type: "module" });
    const close = () => {
      signal.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const fail = (error: unknown) => {
      close();
      reject(error);
    };
    const onAbort = () => fail(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });

    worker.onmessage = ({ data }: MessageEvent<MeshTopologyComparisonReply>) => {
      close();
      if (data.ok) resolve(data.comparison);
      else reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      fail(new Error(event.message || "The topology comparison worker could not run."));
    };
    worker.onmessageerror = () => fail(new Error("Could not read the topology comparison result."));
    try {
      // Transfer only copies of the vertex and index views. The source buffers
      // stay available to the viewport, inspector, and project persistence.
      const positions = mesh.positions.slice();
      const indices = mesh.indices?.slice() ?? null;
      const transfer: Transferable[] = [positions.buffer];
      if (indices) transfer.push(indices.buffer);
      const request: MeshTopologyComparisonRequest = { positions, indices, tolerance, inspectIndexedEdges };
      worker.postMessage(request, transfer);
    } catch (error) {
      fail(error);
    }
  });
}
