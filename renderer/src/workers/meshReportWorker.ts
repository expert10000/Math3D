import { createMeshReportBundle } from "../mesh/meshReportBundle";
import { verifyMeshNumerically, meshReferenceFixture, DEFAULT_MESH_REFERENCE } from "../mesh/meshReportVerification";
import type { MeshReferenceSpec } from "../mesh/meshReportVerification";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { MeshAnalysisMeshIdentity, MeshAnalysisResultStore, MeshAnalysisResult } from "../mesh/analysisResultStore";
self.onmessage = (event: MessageEvent<{ type: "bundle" | "verify" | "benchmarks"; mesh: SurfaceMeshData;
  identity: MeshAnalysisMeshIdentity; store: MeshAnalysisResultStore; results: Record<string, MeshAnalysisResult>; reference: MeshReferenceSpec; preview?: boolean }>) => {
  const request = event.data;
  try {
    const value = request.type === "bundle" ? createMeshReportBundle(request.mesh, request.identity, request.store, request.results, undefined, request.preview)
      : request.type === "verify" ? verifyMeshNumerically(request.mesh, request.identity.key, request.reference)
      : (["sphere", "torus"] as const).map(kind => verifyMeshNumerically(meshReferenceFixture(kind), `benchmark:${kind}`,
        { ...DEFAULT_MESH_REFERENCE, kind, refinements: 2 }));
    self.postMessage({ ok: true, value });
  } catch (error) { self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) }); }
};
