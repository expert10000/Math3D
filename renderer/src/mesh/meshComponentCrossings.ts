import { Box3, Vector3 } from "three";

export const MAX_CROSSING_PAIR_CHECKS = 1_000_000;
const MAX_EXAMPLES = 32;
const MAX_FACE_CACHE = 8_192;
const RELATIVE_TOLERANCE = 1e-8;

type Point3 = { x: number; y: number; z: number };
type Face = {
  points: [Vector3, Vector3, Vector3];
  normal: Vector3;
  bounds: Box3;
  size: number;
};

export type MeshCrossingPair = {
  firstFace: number;
  secondFace: number;
  segment: [Point3, Point3];
};
export type MeshComponentCrossings = {
  count: number;
  examples: MeshCrossingPair[];
  checkedPairs: number;
  totalPairs: number;
  complete: boolean;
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

function sliceFace(face: Face, plane: Face, tolerance: number): Vector3[] {
  const distances = face.points.map(point => point.clone().sub(plane.points[0]).dot(plane.normal));
  // Strict straddling excludes coplanar faces and faces that only meet along their boundary.
  if (!distances.some(d => d > tolerance) || !distances.some(d => d < -tolerance)) return [];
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

function properCrossing(a: Face, b: Face): [Point3, Point3] | null {
  if (!a.bounds.intersectsBox(b.bounds)) return null;
  const tolerance = Math.min(a.size, b.size) * RELATIVE_TOLERANCE;
  const direction = a.normal.clone().cross(b.normal);
  const length = direction.length();
  if (length <= RELATIVE_TOLERANCE) return null;
  direction.divideScalar(length);
  const sliceA = sliceFace(a, b, tolerance), sliceB = sliceFace(b, a, tolerance);
  if (sliceA.length !== 2 || sliceB.length !== 2) return null;
  // Each plane cuts the interior of its triangle. A positive common interval is a proper crossing.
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

/** Source face ordinals are preserved for the viewport. The budget counts broad-phase pair checks. */
export function checkMeshComponentCrossings(
  positions: Float32Array, indices: Uint32Array, first: Uint32Array, second: Uint32Array,
  budget = MAX_CROSSING_PAIR_CHECKS,
): MeshComponentCrossings {
  const totalPairs = first.length * second.length;
  const limit = Math.min(totalPairs, budget);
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
  let count = 0, checked = 0;
  for (let i = 0; i < first.length && checked < limit; i++) {
    const firstFace = first[i], a = readFace(positions, indices, firstFace);
    for (let j = 0; j < second.length && checked < limit; j++, checked++) {
      const secondFace = second[j];
      const segment = properCrossing(a, getSecondFace(secondFace));
      if (!segment) continue;
      count++;
      if (examples.length < MAX_EXAMPLES) examples.push({ firstFace, secondFace, segment });
    }
  }
  return { count, examples, checkedPairs: checked, totalPairs, complete: checked === totalPairs };
}
