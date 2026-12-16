import { Box3, Vector3 } from "three";

export const MAX_CROSSING_PAIR_CHECKS = 1_000_000;
const MAX_EXAMPLES = 32;
const MAX_FACE_CACHE = 8_192;
const RELATIVE_TOLERANCE = 1e-8;

type Point3 = { x: number; y: number; z: number };
type CrossingSegment = [Point3, Point3];
type Face = {
  points: [Vector3, Vector3, Vector3];
  normal: Vector3;
  bounds: Box3;
  size: number;
};
type CapDiagonal = { corner: number; neighboringTip: Vector3 };

export type MeshFacePair = {
  firstFace: number;
  secondFace: number;
  /** Present for a proper transverse crossing. */
  segment?: CrossingSegment;
};
export type MeshCrossingPair = MeshFacePair & { segment: CrossingSegment };
type MeshComponentPairCheck<Pair extends MeshFacePair> = {
  count: number;
  examples: Pair[];
  checkedPairs: number;
  totalPairs: number;
  complete: boolean;
  /** Includes pairs separated by the sweep as well as pairs checked individually. */
  resolvedPairs?: number;
};

export type MeshComponentCrossings = MeshComponentPairCheck<MeshCrossingPair>;
export type MeshComponentCoplanarOverlaps = MeshComponentPairCheck<MeshFacePair> & { kind: "coplanar-overlap" };
export type MeshComponentIntersectionResult = MeshComponentCrossings | MeshComponentCoplanarOverlaps;

export type MeshCapIntersectionCheck = MeshComponentCrossings & {
  coplanarOverlap: { count: number; firstSourceFace: number | null };
};

export function meshCrossingFacePatch(positions: Float32Array, indices: Uint32Array, face: number): Float32Array {
  const patch = new Float32Array(9);
  for (let corner = 0; corner < 3; corner++) {
    const vertex = indices[face * 3 + corner] * 3;
    patch.set(positions.subarray(vertex, vertex + 3), corner * 3);
  }
  return patch;
}

function readFace(positions: Float32Array, indices: Uint32Array, face: number): Face {
  const offset = face * 3;
  if (offset + 2 >= indices.length) throw new Error("A selected face is missing from this mesh revision.");
  const points: Face["points"] = [
    new Vector3().fromArray(positions, indices[offset] * 3),
    new Vector3().fromArray(positions, indices[offset + 1] * 3),
    new Vector3().fromArray(positions, indices[offset + 2] * 3),
  ];
  const [a, b, c] = points;
  const normal = b.clone().sub(a).cross(c.clone().sub(a));
  const length = normal.length();
  if (!Number.isFinite(length) || length === 0) throw new Error(`Face f${face} is invalid or degenerate.`);
  const bounds = new Box3().setFromPoints(points);
  return { points, normal: normal.divideScalar(length), bounds, size: bounds.getSize(new Vector3()).length() };
}

function sliceFace(face: Face, plane: Face, tolerance: number, diagonals?: readonly CapDiagonal[]): Vector3[] {
  const offset = new Vector3();
  const distanceToPlane = (point: Vector3) => offset.subVectors(point, plane.points[0]).dot(plane.normal);
  const distances = face.points.map(distanceToPlane);
  if (!distances.some(d => d > tolerance) || !distances.some(d => d < -tolerance)) {
    if (!diagonals) return [];
    for (const { corner, neighboringTip } of diagonals) {
      const next = (corner + 1) % 3;
      if (Math.abs(distances[corner]) > tolerance || Math.abs(distances[next]) > tolerance) continue;
      const ownSide = distances[(corner + 2) % 3], otherSide = distanceToPlane(neighboringTip);
      // The plane cuts the patch interior only when the two incident triangles lie on opposite sides.
      if ((ownSide > tolerance && otherSide < -tolerance) || (ownSide < -tolerance && otherSide > tolerance)) {
        return [face.points[corner], face.points[next]];
      }
    }
    return [];
  }
  const slice: Vector3[] = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    const a = distances[i], b = distances[j];
    if (Math.abs(a) <= tolerance) {
      slice.push(face.points[i]);
    } else if ((a > tolerance && b < -tolerance) || (a < -tolerance && b > tolerance)) {
      slice.push(face.points[i].clone().lerp(face.points[j], a / (a - b)));
    }
  }
  return slice;
}

function properCrossing(a: Face, b: Face, diagonals?: readonly CapDiagonal[]): [Point3, Point3] | null {
  if (!a.bounds.intersectsBox(b.bounds)) return null;
  const tolerance = Math.min(a.size, b.size) * RELATIVE_TOLERANCE;
  const direction = a.normal.clone().cross(b.normal);
  const length = direction.length();
  if (length <= RELATIVE_TOLERANCE) return null;
  direction.divideScalar(length);
  const sliceA = sliceFace(a, b, tolerance, diagonals), sliceB = sliceFace(b, a, tolerance);
  if (sliceA.length !== 2 || sliceB.length !== 2) return null;
  // Both slices cut through their inputs, including the cap patch interior on a shared diagonal.
  const origin = sliceA[0];
  const project = (point: Vector3) => point.clone().sub(origin).dot(direction);
  const aEnd = project(sliceA[1]), bStart = project(sliceB[0]), bEnd = project(sliceB[1]);
  const start = Math.max(Math.min(0, aEnd), Math.min(bStart, bEnd));
  const end = Math.min(Math.max(0, aEnd), Math.max(bStart, bEnd));
  if (end - start <= tolerance) return null;
  const pointAt = (t: number): Point3 => ({
    x: origin.x + direction.x * t, y: origin.y + direction.y * t, z: origin.z + direction.z * t,
  });
  return [pointAt(start), pointAt(end)];
}

function hasCoplanarAreaOverlap(a: Face, b: Face): boolean {
  if (!a.bounds.intersectsBox(b.bounds)) return false;
  const normal = a.normal;
  if (new Vector3().crossVectors(normal, b.normal).length() > RELATIVE_TOLERANCE) return false;
  const tolerance = Math.min(a.size, b.size) * RELATIVE_TOLERANCE;
  const origin = a.points[0];
  const pointOffset = new Vector3();
  if (b.points.some(point => Math.abs(pointOffset.subVectors(point, origin).dot(normal)) > tolerance)) return false;

  // Strict overlap on each in-plane edge normal is equivalent to intersecting triangle interiors.
  const axis = new Vector3();
  const project = (point: Vector3) => pointOffset.subVectors(point, origin).dot(axis);
  for (const { points } of [a, b]) {
    for (let edge = 0; edge < 3; edge++) {
      axis.subVectors(points[(edge + 1) % 3], points[edge]).cross(normal).normalize();
      const projectionA = a.points.map(project), projectionB = b.points.map(project);
      const overlap = Math.min(Math.max(...projectionA), Math.max(...projectionB)) -
        Math.max(Math.min(...projectionA), Math.min(...projectionB));
      if (overlap <= tolerance) return false;
    }
  }
  return true;
}

/** Source face ordinals are preserved for the viewport. The budget counts broad-phase pair checks. */
export function checkMeshComponentCrossings(
  positions: Float32Array, indices: Uint32Array, first: Uint32Array, second: Uint32Array,
  budget = MAX_CROSSING_PAIR_CHECKS,
): MeshComponentCrossings {
  return checkMeshFacePairs(positions, indices, first, second, budget, false).crossings;
}

/** Recheck just one recorded pair. Use the crossing computed from the current buffers. */
export function verifyRecordedMeshCrossing(
  positions: Float32Array, indices: Uint32Array, { firstFace, secondFace }: Pick<MeshCrossingPair, "firstFace" | "secondFace">,
): MeshCrossingPair | null {
  if (!Number.isSafeInteger(firstFace) || !Number.isSafeInteger(secondFace) ||
      firstFace < 0 || firstFace >= secondFace || secondFace >= Math.floor(indices.length / 3)) return null;
  return checkMeshComponentCrossings(positions, indices, Uint32Array.of(firstFace), Uint32Array.of(secondFace)).examples[0] ?? null;
}

function capDiagonalsByOwner(positions: Float32Array, indices: Uint32Array, cap: Uint32Array): Map<number, CapDiagonal[]> {
  const incidents = new Map<string, { face: number; corner: number; tip: number }[]>();
  for (const face of cap) {
    const offset = face * 3;
    for (let corner = 0; corner < 3; corner++) {
      const from = indices[offset + corner], to = indices[offset + (corner + 1) % 3];
      const key = from < to ? `${from}:${to}` : `${to}:${from}`;
      const incident = { face, corner, tip: indices[offset + (corner + 2) % 3] };
      const edge = incidents.get(key);
      if (edge) edge.push(incident);
      else incidents.set(key, [incident]);
    }
  }
  const owners = new Map<number, CapDiagonal[]>();
  for (const edge of incidents.values()) {
    if (edge.length !== 2) continue;
    const [owner, neighbor] = edge;
    if (owner.face === neighbor.face) continue;
    // Test a shared edge once, within its owner's existing cap/source pair budget.
    const diagonal = { corner: owner.corner, neighboringTip: new Vector3().fromArray(positions, neighbor.tip * 3) };
    const owned = owners.get(owner.face);
    if (owned) owned.push(diagonal);
    else owners.set(owner.face, [diagonal]);
  }
  return owners;
}

export function checkMeshCapIntersections(
  positions: Float32Array, indices: Uint32Array, cap: Uint32Array, source: Uint32Array,
  budget = MAX_CROSSING_PAIR_CHECKS,
): MeshCapIntersectionCheck {
  const { crossings, coplanarOverlap } = checkMeshFacePairs(positions, indices, cap, source, budget, true);
  return { ...crossings, coplanarOverlap };
}

function checkMeshFacePairs(
  positions: Float32Array, indices: Uint32Array, first: Uint32Array, second: Uint32Array,
  budget: number, checkingCap: boolean,
) {
  const totalPairs = first.length * second.length;
  const limit = Math.min(totalPairs, budget);
  const capDiagonals = checkingCap ? capDiagonalsByOwner(positions, indices, first) : undefined;
  const secondFaces = new Map<number, Face>();
  const getSecondFace = (ordinal: number) => {
    let face = secondFaces.get(ordinal);
    if (!face) {
      face = readFace(positions, indices, ordinal);
      if (secondFaces.size < MAX_FACE_CACHE) secondFaces.set(ordinal, face);
    }
    return face;
  };
  const examples: MeshCrossingPair[] = [];
  const coplanarOverlap: MeshCapIntersectionCheck["coplanarOverlap"] = { count: 0, firstSourceFace: null };
  let count = 0, checked = 0;
  for (let i = 0; i < first.length && checked < limit; i++) {
    const firstFace = first[i], a = readFace(positions, indices, firstFace);
    const diagonals = capDiagonals?.get(firstFace);
    for (let j = 0; j < second.length && checked < limit; j++, checked++) {
      const secondFace = second[j];
      const b = getSecondFace(secondFace);
      const segment = properCrossing(a, b, diagonals);
      if (segment) {
        count++;
        if (examples.length < MAX_EXAMPLES) examples.push({ firstFace, secondFace, segment });
      } else if (checkingCap && hasCoplanarAreaOverlap(a, b)) {
        coplanarOverlap.count++;
        coplanarOverlap.firstSourceFace ??= secondFace;
      }
    }
  }
  return { crossings: { count, examples, checkedPairs: checked, totalPairs, complete: checked === totalPairs }, coplanarOverlap };
}

export function checkMeshComponentSelfCrossings(
  positions: Float32Array, indices: Uint32Array, faceOrdinals: Uint32Array,
  budget = MAX_CROSSING_PAIR_CHECKS,
): MeshComponentCrossings {
  return scanMeshComponentPairs(positions, indices, faceOrdinals, budget, (a, b) => {
    const segment = properCrossing(a, b);
    return segment ? { segment } : null;
  });
}

export function checkMeshComponentCoplanarOverlaps(
  positions: Float32Array, indices: Uint32Array, faceOrdinals: Uint32Array,
  budget = MAX_CROSSING_PAIR_CHECKS,
): MeshComponentCoplanarOverlaps {
  const overlap = {};
  const result = scanMeshComponentPairs(positions, indices, faceOrdinals, budget,
    (a, b) => hasCoplanarAreaOverlap(a, b) ? overlap : null);
  return { kind: "coplanar-overlap", ...result };
}

function scanMeshComponentPairs<Details extends object>(
  positions: Float32Array, indices: Uint32Array, faceOrdinals: Uint32Array, budget: number,
  checkPair: (a: Face, b: Face) => Details | null,
): MeshComponentPairCheck<MeshFacePair & Details> {
  const bounds = new Box3();
  const faces = Array.from(faceOrdinals, ordinal => {
    const face = readFace(positions, indices, ordinal);
    bounds.union(face.bounds);
    return { ordinal, face };
  });
  const size = bounds.getSize(new Vector3());
  const axis = size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z";
  faces.sort((a, b) => a.face.bounds.min[axis] - b.face.bounds.min[axis] || a.ordinal - b.ordinal);

  const examples: (MeshFacePair & Details)[] = [];
  const totalPairs = faces.length * Math.max(0, faces.length - 1) / 2;
  let count = 0, checkedPairs = 0, resolvedPairs = 0;
  for (let i = 0; i + 1 < faces.length; i++) {
    const a = faces[i];
    let j = i + 1;
    for (; j < faces.length && faces[j].face.bounds.min[axis] <= a.face.bounds.max[axis]; j++) {
      if (checkedPairs >= budget) return { count, examples, checkedPairs, resolvedPairs, totalPairs, complete: false };
      checkedPairs++;
      resolvedPairs++;
      const b = faces[j];
      // Shared vertices and edges are allowed here. The selected predicate excludes contact alone.
      const details = checkPair(a.face, b.face);
      if (!details) continue;
      count++;
      if (examples.length < MAX_EXAMPLES) examples.push({
        firstFace: Math.min(a.ordinal, b.ordinal), secondFace: Math.max(a.ordinal, b.ordinal), ...details,
      });
    }
    // Every remaining bound starts beyond this face along the sweep axis.
    resolvedPairs += faces.length - j;
  }
  return { count, examples, checkedPairs, resolvedPairs, totalPairs, complete: true };
}
