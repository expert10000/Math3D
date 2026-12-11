/// <reference lib="webworker" />

import { computeMeshTopologyInterpretations } from "../mesh/meshTopologyInterpretation";
import type { MeshTopologyInspectorDetails } from "../mesh/topologyInspector";
import type { MeshTopologyComparisonReply, MeshTopologyComparisonRequest, MeshTopologyComparisonSummary } from "../mesh/meshTopologyComparison";

const summarize = (details: MeshTopologyInspectorDetails): MeshTopologyComparisonSummary => ({
  vertexCount: details.vertexCount,
  faceCount: details.faceCount,
  edgeCount: details.edgeCount,
  boundaryEdgeCount: details.boundaryEdgeCount,
  boundaryLoopCount: details.boundaryLoops.length,
  nonManifoldEdgeCount: details.nonManifoldEdgeCount,
  nonManifoldVertexCount: details.nonManifoldVertexCount,
  connectedComponentCount: details.connectedComponentCount,
  manifold: details.manifold,
  closed: details.closed,
  watertight: details.watertight,
});

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = ({ data }: MessageEvent<MeshTopologyComparisonRequest>) => {
  let reply: MeshTopologyComparisonReply;
  try {
    const result = computeMeshTopologyInterpretations(data, data.tolerance, {
      includeNonManifoldEdgeExamples: data.inspectIndexedEdges,
    });
    reply = {
      ok: true,
      comparison: {
        method: result.method,
        tolerance: result.tolerance,
        mergedVertexCount: result.mergedVertexCount,
        collapsedFaceCount: result.collapsedFaceCount,
        indexedSource: summarize(result.indexedSource),
        spatialWeld: summarize(result.spatialWeld),
        indexedNonManifoldEdges: result.indexedSource.nonManifoldEdgeExamples ?? [],
      },
    };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? error.message : "Topology comparison failed." };
  }
  scope.postMessage(reply);
};
