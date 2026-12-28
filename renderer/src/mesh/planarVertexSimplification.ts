import { Triangle, Vector3 } from "three";
import type { SurfaceMeshData } from "./surfaceMesh";

const MAX_RIM_VERTICES = 12;
const edgeKey = (a: number, b: number) => a < b ? `${a}-${b}` : `${b}-${a}`;

/** Retriangulate a convex fan, optionally preserving one straight interior crease. */
export function simplifyPlanarVertex(source: SurfaceMeshData, vertex: number, preserveCrease = false) {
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
  const original = points.map((point, i) => new Triangle(center, point, points[(i + 1) % points.length]));
  const order = points.map((_, i) => i);
  let sectors = [order];
  let crease: { sourceVertices: [number, number]; dihedralDegrees: number } | undefined;
  if (preserveCrease) {
    const normals = original.map(triangle => triangle.getNormal(new Vector3()));
    if (normals.some(normal => normal.lengthSq() === 0)) throw Error("The crease fan contains a degenerate triangle.");
    const turns = order.filter(i => normals[i].distanceTo(normals[(i + order.length - 1) % order.length]) > tolerance);
    if (turns.length !== 2) throw Error("Choose one interior vertex on a single straight crease between two flat patches.");
    const [a, b] = turns;
    const axis = points[b].clone().sub(points[a]), offset = center.clone().sub(points[a]);
    const length = axis.length(), fraction = offset.dot(axis) / length ** 2;
    if (!(length > tolerance && fraction > tolerance && fraction < 1 - tolerance) ||
        offset.cross(axis).length() > tolerance * length) {
      throw Error("The crease vertex must lie between its two rim neighbors on the crease line.");
    }
    const dihedralDegrees = normals[a].angleTo(normals[b]) * 180 / Math.PI;
    if (!(dihedralDegrees >= 1 && dihedralDegrees <= 150))
      throw Error("The crease angle must be between 1° and 150°.");
    sectors = [order.slice(a, b + 1), [...order.slice(b), ...order.slice(0, a + 1)]];
    crease = { sourceVertices: [rim[a], rim[b]], dihedralDegrees };
  }

  if (uvs && uvs.length !== vertexCount * 2) throw Error("Removing the vertex would change the texture mapping.");
  if (normals && normals.length !== vertexCount * 3) throw Error("Removing the vertex would change the supplied normal field.");

  function verifySector(sector: number[]) {
    if (sector.length < 3) throw Error("Each side of the crease needs a convex patch.");
    const [a, b, c] = sector.map(i => points[i]);
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.length() <= tolerance) throw Error("The rim has no usable plane.");
    normal.normalize();
    if ([center, ...sector.map(i => points[i])].some(point =>
      !Number.isFinite(point.lengthSq()) || Math.abs(point.clone().sub(a).dot(normal)) > tolerance)) {
      throw Error("The triangles are not coplanar at the recorded relative tolerance.");
    }
    const signedTurn = (i: number, j: number, point: Vector3) =>
      points[j].clone().sub(points[i]).cross(point.clone().sub(points[i])).dot(normal);
    sector.forEach((i, k) => {
      const j = sector[(k + 1) % sector.length];
      if (sector.some(other => other !== i && other !== j && signedTurn(i, j, points[other]) <= tolerance))
        throw Error("The rim must be a strictly convex, consistently oriented polygon.");
      if ((!crease || k + 1 < sector.length) && signedTurn(i, j, center) <= tolerance)
        throw Error("The selected vertex lies outside or on the rim.");
    });

    const anchors = sector.slice(0, 3).map(i => rim[i]);
    function preservesAttributes(values: Float32Array, stride: number) {
      return [...sector.slice(3).map(i => [rim[i], points[i]] as const), [vertex, center] as const].every(([index, point]) => {
        const weights = Triangle.getBarycoord(point, a, b, c, new Vector3());
        if (!weights) return false;
        for (let k = 0; k < stride; k++) {
          const actual = values[index * stride + k];
          const expected = Math.fround(weights.x * values[anchors[0] * stride + k] +
            weights.y * values[anchors[1] * stride + k] + weights.z * values[anchors[2] * stride + k]);
          if (!Number.isFinite(actual) || actual !== expected) return false;
        }
        return true;
      });
    }
    if (uvs && !preservesAttributes(uvs, 2)) throw Error("Removing the vertex would change the texture mapping.");
    if (normals && !preservesAttributes(normals, 3)) throw Error("Removing the vertex would change the supplied normal field.");
  }

  sectors.forEach(verifySector);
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

  if (crease && existingDiagonals.has(edgeKey(...crease.sourceVertices)))
    throw Error("The preserved crease would reuse an existing mesh edge.");

  // Compare the rim-anchored fans inside each flat patch.
  const chosen = sectors.flatMap(sector => {
    let best: number[][] = [], bestAngle = 0;
    for (let anchor = 0; anchor < sector.length; anchor++) {
      const order = sector.map((_, i) => sector[(anchor + i) % sector.length]);
      if (order.slice(2, -1).some(i => existingDiagonals.has(edgeKey(rim[order[0]], rim[i])))) continue;
      const faces = order.slice(1, -1).map((b, i) => [order[0], b, order[i + 2]]);
      const minimum = Math.min(...faces.flatMap(face => face.map((a, i) => {
        const u = points[face[(i + 1) % 3]].clone().sub(points[a]);
        const v = points[face[(i + 2) % 3]].clone().sub(points[a]);
        return Math.atan2(u.clone().cross(v).length(), u.dot(v));
      })));
      if (minimum > bestAngle + tolerance) {
        best = faces;
        bestAngle = minimum;
      }
    }
    if (!best.length) throw Error("No rim triangulation avoids the existing mesh diagonals.");
    return best;
  });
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
  const packed = { ...source, label: source.label + (crease ? " · crease fan simplified" : " · planar fan simplified"), positions: removeTuple(positions, 3),
    indices: replacement.map(index => index > vertex ? index - 1 : index), uvs: uvs ? removeTuple(uvs, 2) : uvs,
    normals: normals ? removeTuple(normals, 3) : normals, adjacency: null, meanEdgeLength: null, validation: null };
  return { mesh: packed, parents, simplified: { removedVertex: vertex, sourceFaces: incident,
    replacementFace: incident[0], replacementFaces: chosen.map((_, i) => incident[0] + i), rim,
    sourceToPreview: drift(original, remeshed), previewToSource: drift(remeshed, original),
    relativePlanarityTolerance: tolerance, crease } };
}
