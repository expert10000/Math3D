import { ShapeUtils, Vector2, Vector3 } from "three";
import type { MeshCapIntersectionCheck } from "./meshComponentCrossings";
import type { MeshComponentCrossingsRequest } from "./meshComponentCrossingsWorkerClient";
import type { SurfaceMeshData } from "./surfaceMesh";
import type { MeshTopologyBoundaryLoop } from "./topologyInspector";

// Diagnostics already retains the first 12 edges of a loop.
export const MAX_BOUNDARY_CAP_EDGES = 12;
const TOLERANCE = 1e-6;
export const MAX_BOUNDARY_CAP_RELATIVE_WARP = 0.1;

const edgeKey = (a: number, b: number) => a < b ? `${a}-${b}` : `${b}-${a}`;
const turn = (a: Vector2, b: Vector2, c: Vector2) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const side = (a: Vector2, b: Vector2, c: Vector2) => {
  const cross = turn(a, b, c);
  return Math.abs(cross) <= TOLERANCE * a.distanceTo(b) ? 0 : Math.sign(cross);
};
const within = (a: Vector2, b: Vector2, p: Vector2) =>
  p.x >= Math.min(a.x, b.x) - TOLERANCE && p.x <= Math.max(a.x, b.x) + TOLERANCE &&
  p.y >= Math.min(a.y, b.y) - TOLERANCE && p.y <= Math.max(a.y, b.y) + TOLERANCE;

function isSimplePolygon(points: readonly Vector2[]): boolean {
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % count], c = points[(i + 2) % count];
    if (a.distanceTo(b) <= TOLERANCE ||
        (side(a, b, c) === 0 && (within(a, b, c) || within(b, c, a)))) return false;
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue;
      const p = points[j], q = points[(j + 1) % count];
      const pSide = side(a, b, p), qSide = side(a, b, q);
      const aSide = side(p, q, a), bSide = side(p, q, b);
      if ((pSide * qSide < 0 && aSide * bSide < 0) ||
          (pSide === 0 && within(a, b, p)) || (qSide === 0 && within(a, b, q)) ||
          (aSide === 0 && within(p, q, a)) || (bSide === 0 && within(p, q, b))) return false;
    }
  }
  return true;
}

export type PlanarBoundaryCap = {
  indices: Uint32Array;
  outline: Vector3[];
  patch: Float32Array;
  viewDirection: Vector3;
  relativeWarp: number;
};

/** Qualify one indexed loop and build a patch using its existing vertices. */
export function preparePlanarBoundaryCap(mesh: SurfaceMeshData, loop: MeshTopologyBoundaryLoop): PlanarBoundaryCap {
  return prepareBoundaryCap(mesh, loop, false);
}

/** Permit a shallow convex rim to be capped as a graph over its projection plane. */
export function prepareShallowBoundaryCap(mesh: SurfaceMeshData, loop: MeshTopologyBoundaryLoop): PlanarBoundaryCap {
  return prepareBoundaryCap(mesh, loop, true);
}

function prepareBoundaryCap(mesh: SurfaceMeshData, loop: MeshTopologyBoundaryLoop, allowWarp: boolean): PlanarBoundaryCap {
  const { indices, positions } = mesh;
  const ring = loop.vertices;
  if (!indices || indices.length % 3 !== 0 || !loop.closed || ring.length !== loop.edgeCount ||
      ring.length < 3 || ring.length > MAX_BOUNDARY_CAP_EDGES || new Set(ring).size !== ring.length) {
    throw new Error(`Select a closed indexed boundary loop with 3–${MAX_BOUNDARY_CAP_EDGES} edges.`);
  }
  const vertexCount = Math.floor(positions.length / 3);
  const readPoint = (index: number) => new Vector3().fromArray(positions, index * 3);
  if (ring.some(index => !Number.isInteger(index) || index < 0 || index >= vertexCount)) {
    throw new Error("The boundary loop contains an invalid vertex.");
  }
  const outline = ring.map(readPoint);
  const origin = outline[0];
  const offsets = outline.map(point => point.clone().sub(origin));
  const tangent = offsets.reduce((a, b) => a.lengthSq() > b.lengthSq() ? a : b);
  const scale = tangent.length();
  if (!Number.isFinite(scale) || scale === 0) throw new Error("The boundary loop has no usable plane.");

  const u = tangent.clone().divideScalar(scale);
  const unitOffsets = offsets.map(point => point.divideScalar(scale));
  // An area-weighted loop normal would cancel out for a bow tie.
  const normal = unitOffsets.map(point => new Vector3().crossVectors(u, point))
    .reduce((a, b) => a.lengthSq() > b.lengthSq() ? a : b);
  if (normal.lengthSq() <= TOLERANCE ** 2) throw new Error("The boundary loop has no usable plane.");
  normal.normalize();
  const relativeWarp = Math.max(...unitOffsets.map(point => Math.abs(point.dot(normal))));
  if (!Number.isFinite(relativeWarp) || (!allowWarp && relativeWarp > TOLERANCE)) {
    throw new Error("The boundary loop is not planar.");
  }
  if (relativeWarp > MAX_BOUNDARY_CAP_RELATIVE_WARP) {
    throw new Error("The boundary warp exceeds 10% of the loop scale.");
  }
  const warped = relativeWarp > TOLERANCE;
  const v = new Vector3().crossVectors(normal, u);
  const project = (point: Vector3) => new Vector2(point.dot(u), point.dot(v));
  const projected = unitOffsets.map(project);
  if (!isSimplePolygon(projected)) throw new Error("The boundary loop crosses or overlaps itself.");
  const area = ShapeUtils.area(projected);
  if (Math.abs(area) <= TOLERANCE ** 2) throw new Error("The boundary loop has no usable area.");
  if (warped && projected.some((point, i) => projected.some((other, j) =>
    j !== i && j !== (i + 1) % ring.length &&
    side(point, projected[(i + 1) % ring.length], other) !== Math.sign(area)))) {
    throw new Error("A warped cap needs a strictly convex projected boundary.");
  }

  const ringSet = new Set(ring);
  const rim = new Map(ring.map((a, i) => [edgeKey(a, ring[(i + 1) % ring.length]), i]));
  const existing = new Set<string>();
  const rimDirections: number[] = [];
  for (let offset = 0; offset < indices.length; offset += 3) {
    const a = indices[offset], b = indices[offset + 1], c = indices[offset + 2];
    if (!ringSet.has(a) && !ringSet.has(b) && !ringSet.has(c)) continue;
    const triangle = [a, b, c];
    if (triangle.some(vertex => vertex >= vertexCount) || new Set(triangle).size !== 3) {
      throw new Error("The boundary touches an invalid source triangle.");
    }
    for (let corner = 0; corner < 3; corner++) {
      const a = triangle[corner], b = triangle[(corner + 1) % 3];
      if (!ringSet.has(a) || !ringSet.has(b)) continue;
      const key = edgeKey(a, b);
      const rimIndex = rim.get(key);
      if (rimIndex !== undefined) {
        if (existing.has(key)) throw new Error("An edge no longer belongs to the source boundary.");
        const c = readPoint(triangle[(corner + 2) % 3]).sub(origin).divideScalar(scale);
        const next = (rimIndex + 1) % ring.length;
        if (Math.abs(c.dot(normal)) <= TOLERANCE &&
            side(projected[rimIndex], projected[next], project(c)) === Math.sign(area)) {
          throw new Error("The cap would overlap a coplanar face at the boundary.");
        }
        rimDirections.push(a === ring[rimIndex] ? 1 : -1);
      }
      existing.add(key);
    }
  }
  if (rimDirections.length !== ring.length || rimDirections.some(direction => direction !== rimDirections[0])) {
    throw new Error("The boundary needs one consistently oriented source face along each edge.");
  }

  const triangles = ShapeUtils.triangulateShape(projected, []);
  const capIndices: number[] = [];
  const capFollowsRing = rimDirections[0] < 0;
  let totalArea = 0;
  for (const [a, b, c] of triangles) {
    const twiceArea = turn(projected[a], projected[b], projected[c]);
    if (Math.abs(twiceArea) <= TOLERANCE ** 2) throw new Error("The cap contains a degenerate triangle.");
    if (warped) {
      const lifted = unitOffsets[b].clone().sub(unitOffsets[a]).cross(unitOffsets[c].clone().sub(unitOffsets[a]));
      if (Math.abs(lifted.dot(normal)) < Math.SQRT1_2 * lifted.length()) {
        throw new Error("The projected cap contains a triangle tilted more than 45°.");
      }
    }
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const key = edgeKey(ring[from], ring[to]);
      if (!rim.has(key) && existing.has(key)) throw new Error("A cap diagonal would reuse an existing mesh edge.");
    }
    totalArea += Math.abs(twiceArea) / 2;
    const followsRing = Math.sign(twiceArea) === Math.sign(area);
    if (followsRing === capFollowsRing) capIndices.push(ring[a], ring[b], ring[c]);
    else capIndices.push(ring[a], ring[c], ring[b]);
  }
  if (triangles.length !== ring.length - 2 || Math.abs(totalArea - Math.abs(area)) > Math.abs(area) * TOLERANCE) {
    throw new Error("The boundary could not be triangulated without changing its vertices.");
  }

  const patch = new Float32Array(capIndices.length * 3);
  capIndices.forEach((index, i) => patch.set(positions.subarray(index * 3, index * 3 + 3), i * 3));
  const viewDirection = normal.multiplyScalar(Math.sign(area) * (capFollowsRing ? 1 : -1))
    .addScaledVector(u, 0.38).addScaledVector(v, 0.24).normalize();
  return { indices: Uint32Array.from(capIndices), outline: [...outline, outline[0]], patch, viewDirection, relativeWarp };
}

function indicesWithCap(mesh: SurfaceMeshData, cap: PlanarBoundaryCap): Uint32Array {
  if (!mesh.indices) throw new Error("The source mesh is no longer indexed.");
  const indices = new Uint32Array(mesh.indices.length + cap.indices.length);
  indices.set(mesh.indices);
  indices.set(cap.indices, mesh.indices.length);
  return indices;
}

export function planarCapCrossingRequest(mesh: SurfaceMeshData, cap: PlanarBoundaryCap): MeshComponentCrossingsRequest {
  const indices = indicesWithCap(mesh, cap);
  const capFaceCount = cap.indices.length / 3;
  const sourceFaceCount = indices.length / 3 - capFaceCount;
  return {
    positions: mesh.positions,
    indices,
    first: Uint32Array.from({ length: capFaceCount }, (_, face) => sourceFaceCount + face),
    second: Uint32Array.from({ length: sourceFaceCount }, (_, face) => face),
  };
}

export function capCrossingsAllowApply(result: MeshCapIntersectionCheck | undefined): boolean {
  return result?.complete === true && result.count === 0 && result.coplanarOverlap.count === 0;
}

export function appendPlanarBoundaryCap(mesh: SurfaceMeshData, cap: PlanarBoundaryCap): SurfaceMeshData {
  const indices = indicesWithCap(mesh, cap);
  return { ...mesh, indices, adjacency: null, meanEdgeLength: null, validation: null };
}
