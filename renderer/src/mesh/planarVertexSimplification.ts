import { Triangle, Vector3 } from "three";
import type { SurfaceMeshData } from "./surfaceMesh";

const MAX_RIM_VERTICES = 12;
const edgeKey = (a: number, b: number) => a < b ? `${a}-${b}` : `${b}-${a}`;

/** Retriangulate one flat, strictly convex fan without moving its rim or changing its affine fields. */
export function simplifyPlanarVertex(source: SurfaceMeshData, vertex: number) {
  const { indices, positions, uvs, normals } = source;
  const vertexCount = positions.length / 3;
  if (!indices || !Number.isInteger(vertex) || vertex < 0 || vertex >= vertexCount)
    throw Error("Select an indexed interior vertex.");
  const faceCount = indices.length / 3;
  const incident: number[] = [];
  const successor = new Map<number, number>();
  for (let face = 0; face < faceCount; face++) {
    const triangle = indices.subarray(face * 3, face * 3 + 3);
    const corner = triangle.indexOf(vertex);
    if (corner < 0) continue;
    const a = triangle[(corner + 1) % 3], b = triangle[(corner + 2) % 3];
    if (a === vertex || b === vertex || a === b || successor.has(a) || incident.length === MAX_RIM_VERTICES)
      throw Error(`Choose an interior vertex shared by 3–${MAX_RIM_VERTICES} consistently wound triangles.`);
    successor.set(a, b);
    incident.push(face);
  }
  const first = successor.keys().next().value;
  const rim: number[] = [];
  const rimVertices = new Set<number>();
  let next = first;
  while (next !== undefined && !rimVertices.has(next)) {
    rim.push(next);
    rimVertices.add(next);
    next = successor.get(next);
  }
  if (rim.length < 3 || rim.length !== incident.length || next !== first)
    throw Error("Choose an interior vertex with one closed link.");

  const tuple = (index: number) => new Vector3().fromArray(positions, index * 3);
  const origin = tuple(rim[0]);
  const points = rim.map(index => tuple(index).sub(origin));
  const center = tuple(vertex).sub(origin);
  const scale = Math.max(...points.map(point => point.length()));
  if (!(scale > 0) || !Number.isFinite(scale)) throw Error("The rim has no usable area.");
  points.forEach(point => point.divideScalar(scale));
  center.divideScalar(scale);
  const tolerance = 64 * Number.EPSILON;
  const normal = new Vector3().crossVectors(points[1], points[2]);
  if (normal.length() <= tolerance) throw Error("The rim has no usable plane.");
  normal.normalize();
  if ([center, ...points].some(point => !Number.isFinite(point.lengthSq()) || Math.abs(point.dot(normal)) > tolerance))
    throw Error("The triangles are not coplanar at the recorded relative tolerance.");
  const signedTurn = (a: Vector3, b: Vector3, c: Vector3) =>
    b.clone().sub(a).cross(c.clone().sub(a)).dot(normal);
  for (const [i, a] of points.entries()) {
    const j = (i + 1) % points.length, b = points[j];
    if (points.some((point, k) => k !== i && k !== j && signedTurn(a, b, point) <= tolerance))
      throw Error("The rim must be a strictly convex, consistently oriented polygon.");
    if (signedTurn(a, b, center) <= tolerance) throw Error("The selected vertex lies outside or on the rim.");
  }

  const samplePoints = [...points.slice(3), center];
  const barycentric = samplePoints.map(point => Triangle.getBarycoord(point, points[0], points[1], points[2], new Vector3()));

  function preservesAttributes(values: Float32Array, stride: number) {
    if (values.length !== vertexCount * stride) return false;
    return [...rim.slice(3), vertex].every((index, i) => {
      const weights = barycentric[i];
      if (!weights) return false;
      for (let offset = 0; offset < stride; offset++) {
        const actual = values[index * stride + offset];
        const expected = Math.fround(weights.x * values[rim[0] * stride + offset] +
          weights.y * values[rim[1] * stride + offset] + weights.z * values[rim[2] * stride + offset]);
        if (!Number.isFinite(actual) || actual !== expected) return false;
      }
      return true;
    });
  }
  if (uvs && !preservesAttributes(uvs, 2)) throw Error("Removing the vertex would change the texture mapping.");
  if (normals && !preservesAttributes(normals, 3)) throw Error("Removing the vertex would change the supplied normal field.");

  const removed = new Set(incident);
  const boundary = new Set(rim.map((index, i) => edgeKey(index, rim[(i + 1) % rim.length])));
  const existingDiagonals = new Set<string>();
  for (let face = 0; face < faceCount; face++) {
    if (removed.has(face)) continue;
    const triangle = indices.subarray(face * 3, face * 3 + 3);
    triangle.forEach((a, i) => {
      const b = triangle[(i + 1) % 3], key = edgeKey(a, b);
      if (rimVertices.has(a) && rimVertices.has(b) && !boundary.has(key)) existingDiagonals.add(key);
    });
  }

  // Compare all rim-anchored fans and keep the feasible one with the largest minimum angle.
  let chosen: number[][] = [], bestAngle = 0;
  for (let anchor = 0; anchor < rim.length; anchor++) {
    const order = points.map((_, i) => (anchor + i) % rim.length);
    if (order.slice(2, -1).some(i => existingDiagonals.has(edgeKey(rim[anchor], rim[i])))) continue;
    const faces = order.slice(1, -1).map((b, i) => [anchor, b, order[i + 2]]);
    const minimum = Math.min(...faces.flatMap(face => face.map((a, i) => {
      const u = points[face[(i + 1) % 3]].clone().sub(points[a]);
      const v = points[face[(i + 2) % 3]].clone().sub(points[a]);
      return Math.atan2(u.clone().cross(v).length(), u.dot(v));
    })));
    if (minimum > bestAngle + tolerance) {
      chosen = faces;
      bestAngle = minimum;
    }
  }
  if (!chosen.length) throw Error("No rim triangulation avoids the existing mesh diagonals.");

  const original = points.map((point, i) => new Triangle(center, point, points[(i + 1) % points.length]));
  const remeshed = chosen.map(([a, b, c]) => new Triangle(points[a], points[b], points[c]));
  const centroid = new Vector3(), closest = new Vector3();
  const drift = (from: Triangle[], to: Triangle[]) => scale * Math.max(...from.flatMap(triangle =>
    [triangle.a, triangle.b, triangle.c, triangle.getMidpoint(centroid)].map(point =>
      Math.min(...to.map(other => other.closestPointToPoint(point, closest).distanceTo(point))))));
  const replacement = new Uint32Array((faceCount - 2) * 3);
  const parents: (number | null)[] = [];
  for (let face = 0; face < faceCount; face++) {
    if (face === incident[0]) {
      for (const triangle of chosen) {
        replacement.set(triangle.map(i => rim[i]), parents.length * 3);
        parents.push(null);
      }
    }
    if (removed.has(face)) continue;
    replacement.set(indices.subarray(face * 3, face * 3 + 3), parents.length * 3);
    parents.push(face);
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
    replacementFace: incident[0], replacementFaces: chosen.map((_, i) => incident[0] + i), rim,
    sourceToPreview: drift(original, remeshed), previewToSource: drift(remeshed, original),
    relativePlanarityTolerance: tolerance } };
}
