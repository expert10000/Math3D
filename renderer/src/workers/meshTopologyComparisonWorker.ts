/// <reference lib="webworker" />

import { computeMeshTopologyInterpretations } from "../mesh/meshTopologyInterpretation";
import type { MeshTopologyComparisonReply, MeshTopologyComparisonRequest } from "../mesh/meshTopologyComparison";

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = ({ data }: MessageEvent<MeshTopologyComparisonRequest>) => {
  let reply: MeshTopologyComparisonReply;
  try {
    const result = computeMeshTopologyInterpretations(data, data.tolerance);
    const { spatialWeld } = result;
    reply = {
      ok: true,
      comparison: {
        method: result.method,
        tolerance: result.tolerance,
        mergedVertexCount: result.mergedVertexCount,
        collapsedFaceCount: result.collapsedFaceCount,
        spatialWeld: {
          vertexCount: spatialWeld.vertexCount,
          faceCount: spatialWeld.faceCount,
          edgeCount: spatialWeld.edgeCount,
          boundaryEdgeCount: spatialWeld.boundaryEdgeCount,
          boundaryLoopCount: spatialWeld.boundaryLoops.length,
          nonManifoldEdgeCount: spatialWeld.nonManifoldEdgeCount,
          nonManifoldVertexCount: spatialWeld.nonManifoldVertexCount,
          connectedComponentCount: spatialWeld.connectedComponentCount,
          manifold: spatialWeld.manifold,
          closed: spatialWeld.closed,
          watertight: spatialWeld.watertight,
        },
      },
    };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? error.message : "Topology comparison failed." };
  }
  scope.postMessage(reply);
};
