import { Vector3 } from "three";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { geometryMeshPositionIdentities } from "./meshPositionIdentity";
import type { Vec3 } from "./types";

type PlacementSegment = { a: Vec3; b: Vec3 };
type EdgeIncidence = {
  a: number;
  b: number;
  direction: number;
  normal: Vector3;
  faceCount: number;
  crease: boolean;
};

const MAX_FEATURE_TRIANGLES = 60_000;
const CREASE_COSINE = Math.cos(35 * Math.PI / 180);
const edgeKey = (a: number, b: number) => `${Math.min(a, b)}|${Math.max(a, b)}`;

/** Qualify the entire mesh so a truncated list of faces cannot create false boundaries. */
export function buildGeometryPlacementFeatureEdges(mesh: Pick<SurfaceMeshData, "positions" | "indices">) {
  const { positions, indices } = mesh;
  const vertexCount = positions.length / 3;
  const indexCount = indices?.length ?? vertexCount;
  if (!Number.isInteger(vertexCount) || vertexCount > 3 * MAX_FEATURE_TRIANGLES ||
    indexCount % 3 !== 0 || indexCount / 3 > MAX_FEATURE_TRIANGLES || !positions.every(Number.isFinite)) return null;

  const identities = geometryMeshPositionIdentities(mesh);
  const incidence = new Map<string, EdgeIncidence>();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let i = 0; i < indexCount; i += 3) {
    const ia = indices ? indices[i] : i;
    const ib = indices ? indices[i + 1] : i + 1;
    const ic = indices ? indices[i + 2] : i + 2;
    if (ia >= vertexCount || ib >= vertexCount || ic >= vertexCount) return null;
    const u = identities[ia], v = identities[ib], w = identities[ic];
    if (u === v || v === w || w === u) continue;

    a.fromArray(positions, u * 3);
    b.fromArray(positions, v * 3).sub(a);
    c.fromArray(positions, w * 3).sub(a);
    const normal = new Vector3().crossVectors(b, c);
    const length = normal.length();
    if (!(length > 0) || !Number.isFinite(length)) continue;
    normal.multiplyScalar(1 / length);

    for (const [from, to] of [[u, v], [v, w], [w, u]]) {
      const key = edgeKey(from, to);
      const direction = from < to ? 1 : -1;
      const edge = incidence.get(key);
      if (!edge) {
        incidence.set(key, { a: from, b: to, direction, normal, faceCount: 1, crease: false });
      } else if (++edge.faceCount === 2) {
        const dot = edge.normal.dot(normal);
        // Align the normals across the shared edge and discard coplanar faces even with reversed winding.
        const alignedDot = edge.direction === direction ? -dot : dot;
        edge.crease = Math.abs(dot) < 1 - 1e-10 && alignedDot <= CREASE_COSINE;
      }
    }
  }

  const point = (index: number): Vec3 => {
    const i = index * 3;
    return { x: positions[i], y: positions[i + 1], z: positions[i + 2] };
  };
  const features = new Map<string, PlacementSegment>();
  for (const [key, edge] of incidence) {
    if (edge.faceCount === 1 || (edge.faceCount === 2 && edge.crease))
      features.set(key, { a: point(edge.a), b: point(edge.b) });
  }
  return {
    segments: [...features.values()],
    edgeForVertices: (first: number, second: number) => features.get(edgeKey(identities[first], identities[second])),
  };
}

export function nearestPointOnSegments(
  query: Vec3, segments: readonly PlacementSegment[],
): { point: Vec3 | null; distSq: number } {
  const q = new Vector3(query.x, query.y, query.z);
  const a = new Vector3(), b = new Vector3(), ab = new Vector3(), aq = new Vector3(), closest = new Vector3();
  let best: Vec3 | null = null;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const segment of segments) {
    a.set(segment.a.x, segment.a.y, segment.a.z);
    b.set(segment.b.x, segment.b.y, segment.b.z);
    ab.subVectors(b, a);
    const lenSq = ab.lengthSq();
    if (lenSq <= 1e-12) continue;
    aq.subVectors(q, a);
    const t = Math.max(0, Math.min(1, aq.dot(ab) / lenSq));
    closest.copy(a).addScaledVector(ab, t);
    const distSq = closest.distanceToSquared(q);
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = { x: closest.x, y: closest.y, z: closest.z };
    }
  }
  return { point: best, distSq: bestDistSq };
}
