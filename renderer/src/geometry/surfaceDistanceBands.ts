import {prepareContinuousSurfacePath} from "./continuousSurfacePath";
import {dijkstraDistancesAndPrev,reconstructPath} from "../math/selection/geodesicGraph";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";

type Point = [number, number, number];
const barycentricTolerance = Number.EPSILON * 32;
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Sampled valid routes through face interiors. Not an exact continuous distance field. */
export function surfaceDistanceBands(mesh: SurfaceMeshData, source: Point, target: Point | null,
  detail: "balanced" | "fine" = "balanced", includeContourMesh = false) {
  const prepared = prepareContinuousSurfacePath(mesh, source, target ?? source);
  const {V, F} = prepared.request.mesh;
  const reduced = detail === "fine" && F.length > 12000;
  const steps = detail === "fine" && !reduced ? 4 : 2;
  const points = V.slice();
  const edgeNodes = new Map<string, number[]>();
  const faceNodes = F.map(face => {
    const perimeter: number[] = [];
    for (let i = 0; i < 3; i++) {
      const from = face[i], to = face[(i + 1) % 3];
      const a = Math.min(from, to), b = Math.max(from, to), key = `${a}:${b}`;
      let ids = edgeNodes.get(key);
      if (!ids) {
        ids = [];
        for (let j = 1; j < steps; j++) {
          ids.push(points.length);
          points.push(V[a].map((v, k) => v * (1 - j / steps) + V[b][k] * j / steps));
        }
        edgeNodes.set(key, ids);
      }
      perimeter.push(from, ...(from === a ? ids : [...ids].reverse()));
    }
    const center = points.length;
    points.push([0, 1, 2].map(k => face.reduce((sum, id) => sum + V[id][k] / 3, 0)));
    return {perimeter, center};
  });
  const normalize = (point: Point) => point.map((v, i) => (v - prepared.origin[i]) / prepared.scale);
  const toWorld = (point: number[]) => point.map((v, i) => prepared.origin[i] + v * prepared.scale) as Point;
  const start = points.length;
  points.push(normalize(prepared.source));
  const end = target ? points.length : null;
  if (end !== null) points.push(normalize(prepared.target));
  const neighbors = points.map(() => [] as number[]), weights = points.map(() => [] as number[]);
  const connect = (a: number, b: number, reverse = true) => {
    const length = distance(points[a], points[b]);
    neighbors[a].push(b);
    weights[a].push(length);
    if (reverse) {
      neighbors[b].push(a);
      weights[b].push(length);
    }
  };
  const sourceLocation = prepared.request.sources[0];
  const targetLocation = prepared.request.target;
  const support = (location: typeof sourceLocation) => F[location.face].filter((_, i) => location.bary[i] > barycentricTolerance);
  const sourceSupport = support(sourceLocation), targetSupport = support(targetLocation);
  const sourceWeights = new Map(F[sourceLocation.face].map((id, i) => [id, sourceLocation.bary[i]]));
  const contourIndices: number[] = [];
  let sharesFace = false;
  faceNodes.forEach(({perimeter, center}, faceIndex) => {
    const nodes = [...perimeter, center];
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) connect(nodes[i], nodes[j]);
    const face = F[faceIndex];
    const containsSource = sourceSupport.every(vertex => face.includes(vertex));
    const containsTarget = end !== null && targetSupport.every(vertex => face.includes(vertex));
    if (containsSource) for (const node of nodes) connect(start, node);
    // The destination is a sink. Visiting it can extend the preview path, but cannot change the source field.
    if (containsTarget) for (const node of nodes) connect(node, end, false);
    sharesFace ||= containsSource && containsTarget;
    if (!includeContourMesh) return;

    const fanCenter = containsSource && sourceSupport.length === 3 ? start : center;
    const boundary = [...perimeter];
    if (containsSource && sourceSupport.length === 2) {
      // Insert an edge pick into both incident fans at the corresponding location in each winding.
      const edge = face.findIndex((from, i) => sourceWeights.get(from)! > barycentricTolerance &&
        sourceWeights.get(face[(i + 1) % 3])! > barycentricTolerance);
      const fromWeight = sourceWeights.get(face[edge])!;
      const toWeight = sourceWeights.get(face[(edge + 1) % 3])!;
      const sample = steps * toWeight / (fromWeight + toWeight);
      if (Math.abs(sample - Math.round(sample)) > barycentricTolerance) boundary.splice(edge * steps + Math.ceil(sample), 0, start);
    }
    for (let i = 0; i < boundary.length; i++) contourIndices.push(fanCenter, boundary[i], boundary[(i + 1) % boundary.length]);
  });
  if (sharesFace && end !== null) connect(start, end, false);
  const {dist, prev} = dijkstraDistancesAndPrev({seedIndex: start, neighbors, weights});
  const finite = (value: number) => Number.isFinite(value * prepared.scale) ? value * prepared.scale : null;
  const path = end === null ? [] : reconstructPath(prev, start, end).map(id => toWorld(points[id]));
  if (path.length === 1) path.push([...path[0]]);
  // The target is never included in the contour mesh or its range.
  const contourMesh = includeContourMesh ? {
    positions: points.slice(0, start + 1).flatMap(toWorld),
    values: Array.from(dist.subarray(0, start + 1), finite),
    indices: contourIndices,
  } : null;
  return {
    values: prepared.vertexMap.map(id => finite(dist[id])), source: prepared.source,
    target: target ? prepared.target : null, path, length: end === null ? null : finite(dist[end]),
    reduced, nodes: points.length, contourMesh,
  };
}
