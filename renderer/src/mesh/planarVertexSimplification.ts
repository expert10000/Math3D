import { Triangle, Vector3 } from "three";
import type { SurfaceMeshData } from "./surfaceMesh";

/** Replace a three-face fan by its rim triangle, retaining the indexed rim and its attributes. */
export function simplifyPlanarVertex(source: SurfaceMeshData, vertex: number) {
  const { indices, positions, uvs, normals } = source;
  const vertexCount = positions.length / 3;
  if (!indices || !Number.isInteger(vertex) || vertex < 0 || vertex >= vertexCount)
    throw Error("Select an indexed interior vertex.");
  const faceCount = indices.length / 3;
  const incident: number[] = [];
  const rim = new Map<number, number>();
  for (let face = 0; face < faceCount; face++) {
    const triangle = indices.subarray(face * 3, face * 3 + 3);
    const corner = triangle.indexOf(vertex);
    if (corner < 0) continue;
    const a = triangle[(corner + 1) % 3], b = triangle[(corner + 2) % 3];
    if (a === vertex || b === vertex || a === b || rim.has(a) || incident.length === 3)
      throw Error("Choose an interior vertex shared by three consistently wound triangles.");
    rim.set(a, b);
    incident.push(face);
  }
  const a = rim.keys().next().value;
  const b = a === undefined ? undefined : rim.get(a);
  const c = b === undefined ? undefined : rim.get(b);
  if (incident.length !== 3 || a === undefined || b === undefined || c === undefined ||
      a === b || b === c || c === a || rim.get(c) !== a)
    throw Error("Choose an interior vertex with one closed three-edge link.");

  const tuple = (index: number) => new Vector3().fromArray(positions, index * 3);
  const origin = tuple(a);
  const p = tuple(b).sub(origin), q = tuple(c).sub(origin), center = tuple(vertex).sub(origin);
  const scale = Math.max(p.length(), q.length(), p.distanceTo(q));
  if (!(scale > 0) || !Number.isFinite(scale)) throw Error("The rim triangle has no usable area.");
  p.divideScalar(scale); q.divideScalar(scale); center.divideScalar(scale);
  const tolerance = 64 * Number.EPSILON;
  const normal = new Vector3().crossVectors(p, q);
  if (normal.length() <= tolerance || Math.abs(center.dot(normal.normalize())) > tolerance)
    throw Error("The three triangles are not coplanar at the recorded relative tolerance.");
  const weights = Triangle.getBarycoord(center, new Vector3(), p, q, new Vector3());
  if (!weights || Math.min(weights.x, weights.y, weights.z) <= tolerance)
    throw Error("The selected vertex lies outside or on the rim.");
  const [firstVertex, secondVertex, thirdVertex] = [a, b, c];
  const { x, y, z } = weights;

  function preservesAttributes(values: Float32Array, stride: number) {
    if (values.length !== vertexCount * stride) return false;
    return Array.from({ length: stride }, (_, offset) => {
      const actual = values[vertex * stride + offset];
      const first = values[firstVertex * stride + offset], second = values[secondVertex * stride + offset];
      const third = values[thirdVertex * stride + offset];
      const expected = Math.fround(x * first + y * second + z * third);
      return Number.isFinite(actual) && Number.isFinite(expected) && actual === expected;
    }).every(Boolean);
  }
  if (uvs && !preservesAttributes(uvs, 2)) throw Error("Removing the vertex would change the texture mapping.");
  if (normals && !preservesAttributes(normals, 3)) throw Error("Removing the vertex would change the supplied normal field.");

  const removed = new Set(incident);
  const replacement = new Uint32Array((faceCount - 2) * 3);
  const parents: (number | null)[] = [];
  for (let face = 0; face < faceCount; face++) {
    if (face !== incident[0] && removed.has(face)) continue;
    const added = face === incident[0];
    replacement.set(added ? [a, b, c] : indices.subarray(face * 3, face * 3 + 3), parents.length * 3);
    parents.push(added ? null : face);
  }
  const removeTuple = (attribute: Float32Array, stride: number) => {
    const output = new Float32Array(attribute.length - stride);
    output.set(attribute.subarray(0, vertex * stride));
    output.set(attribute.subarray((vertex + 1) * stride), vertex * stride);
    return output;
  };
  const packed = { ...source, label: source.label + " · planar fan simplified", positions: removeTuple(positions, 3),
    indices: replacement.map(index => index > vertex ? index - 1 : index), uvs: uvs ? removeTuple(uvs, 2) : uvs,
    normals: normals ? removeTuple(normals, 3) : normals, adjacency: null, meanEdgeLength: null, validation: null };
  return { mesh: packed, parents, simplified: { removedVertex: vertex, sourceFaces: incident,
    replacementFace: incident[0], rim: [a, b, c], relativePlanarityTolerance: tolerance } };
}
