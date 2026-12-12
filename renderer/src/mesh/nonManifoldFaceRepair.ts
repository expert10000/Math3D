import type { SurfaceMeshData } from "./surfaceMesh";
import type { MeshTopologyNonManifoldEdge } from "./topologyInspector";

/** Recheck the observed incidence against the exact index buffer before removing one face. */
export function removeNonManifoldIncidentFace(
  mesh: SurfaceMeshData,
  edge: Pick<MeshTopologyNonManifoldEdge, "a" | "b" | "incidentFaceCount" | "incidentFaceOrdinals">,
  faceOrdinal: number,
): SurfaceMeshData {
  const { indices } = mesh;
  if (!indices || indices.length % 3 !== 0 || edge.incidentFaceCount !== 3 ||
      edge.incidentFaceOrdinals.length !== 3 || !edge.incidentFaceOrdinals.includes(faceOrdinal)) {
    throw new Error("Select an indexed face on an edge with exactly three incident faces.");
  }

  const vertexCount = Math.floor(mesh.positions.length / 3);
  const incidentFaces: number[] = [];
  for (let offset = 0; offset < indices.length; offset += 3) {
    const a = indices[offset], b = indices[offset + 1], c = indices[offset + 2];
    if (a >= vertexCount || b >= vertexCount || c >= vertexCount || a === b || b === c || a === c) continue;
    if ((a === edge.a || b === edge.a || c === edge.a) && (a === edge.b || b === edge.b || c === edge.b)) {
      incidentFaces.push(offset / 3);
      if (incidentFaces.length > 3) break;
    }
  }
  if (incidentFaces.length !== 3 || incidentFaces.some((face, index) => face !== edge.incidentFaceOrdinals[index])) {
    throw new Error("The incident faces changed. Run Compare interpretations again.");
  }

  const removedOffset = faceOrdinal * 3;
  const remaining = new Uint32Array(indices.length - 3);
  remaining.set(indices.subarray(0, removedOffset));
  remaining.set(indices.subarray(removedOffset + 3), removedOffset);
  return { ...mesh, indices: remaining, adjacency: null, meanEdgeLength: null, validation: null };
}
