import {prepareContinuousSurfaceSource,type PreparedContinuousPath} from "./continuousSurfacePath";
import {dijkstraDistancesAndPrev,reconstructPath} from "../math/selection/geodesicGraph";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";

type Point = [number, number, number];
type EdgeSamples = {a: number; b: number; samples: number[]; faces: number[]};
type Crossing = {from: number; to: number; length: number; edgeStart: number; edgeEnd: number; fraction: number; saving: number};
const maxCrossingChecks = 160_000;
const edgeKey = (a: number, b: number) => a < b ? `${a}:${b}` : `${b}:${a}`;
const barycentricTolerance = Number.EPSILON * 32;
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Sampled valid routes through face interiors. Not an exact continuous distance field. */
export function prepareSurfaceDistanceBands(mesh: SurfaceMeshData, source: Point,
  detail: "balanced" | "fine" = "balanced", includeContourMesh = false, sampling: "adaptive" | "uniform" = "adaptive") {
  const prepared = prepareContinuousSurfaceSource(mesh, source);
  const {V, F} = prepared.mesh;
  const reduced = detail === "fine" && F.length > 12000;
  const steps = detail === "fine" && !reduced ? 4 : 2;
  const points: number[][] = V.slice();
  const adaptive = steps === 4 && sampling === "adaptive";
  const edgeNodes = new Map<string, EdgeSamples>();
  const faceNodes = F.map((face, faceIndex) => {
    const perimeter: number[] = [];
    let duplicateSides = 0;
    for (let i = 0; i < 3; i++) {
      const from = face[i], to = face[(i + 1) % 3];
      const a = Math.min(from, to), b = Math.max(from, to), key = edgeKey(a,b);
      let edge = edgeNodes.get(key);
      if (!edge) {
        edge = {a,b,samples:[],faces:[]};
        for (let j = 1; j < steps; j++) {
          edge.samples.push(points.length);
          points.push(V[a].map((v, k) => v * (1 - j / steps) + V[b][k] * j / steps));
        }
        edgeNodes.set(key, edge);
      } else if (adaptive) duplicateSides |= 1 << i;
      edge.faces.push(faceIndex);
      perimeter.push(from, ...(from === a ? edge.samples : [...edge.samples].reverse()));
    }
    const center = points.length;
    points.push([0, 1, 2].map(k => face.reduce((sum, id) => sum + V[id][k] / 3, 0)));
    return {perimeter, center, duplicateSides};
  });
  const normalize = (point: Point) => point.map((v, i) => (v - prepared.origin[i]) / prepared.scale);
  const toWorld = (point: number[]) => point.map((v, i) => prepared.origin[i] + v * prepared.scale) as Point;
  const start = points.length;
  points.push(normalize(prepared.source));
  const neighbors = points.map(() => [] as number[]), weights = points.map(() => [] as number[]);
  let links = 0;
  const connect = (a: number, b: number, length = distance(points[a], points[b])) => {
    links += 2;
    neighbors[a].push(b);
    weights[a].push(length);
    neighbors[b].push(a);
    weights[b].push(length);
  };
  const sourceLocation = prepared.location;
  const support = (location: typeof sourceLocation) => F[location.face].filter((_, i) => location.bary[i] > barycentricTolerance);
  const sourceSupport = support(sourceLocation);
  const sourceWeights = new Map(F[sourceLocation.face].map((id, i) => [id, sourceLocation.bary[i]]));
  const contourIndices: number[] = [];
  // A corner belongs to both incident sides. The center belongs to none.
  const perimeterMasks = Array.from({length: 3 * steps + 1}, (_, index) => {
    if (index === 3 * steps) return 0;
    const side = Math.floor(index / steps);
    return (1 << side) | (index % steps === 0 ? 1 << ((side + 2) % 3) : 0);
  });
  faceNodes.forEach(({perimeter, center, duplicateSides}, faceIndex) => {
    const nodes = [...perimeter, center];
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      // Reserve these duplicate links for crossings through both adjacent faces.
      if (duplicateSides & perimeterMasks[i] & perimeterMasks[j]) continue;
      connect(nodes[i], nodes[j]);
    }
    const face = F[faceIndex];
    const containsSource = sourceSupport.every(vertex => face.includes(vertex));
    if (containsSource) for (const node of nodes) connect(start, node);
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
  const crossings = new Map<string, Crossing>();
  let crossingChecks = 0, crossingsLimited = false;
  const interiorEdges = adaptive ? [...edgeNodes.values()].filter(edge => edge.faces.length === 2) : [];
  const candidatesPerSide = 2 * steps;
  if (interiorEdges.length * candidatesPerSide ** 2 > maxCrossingChecks) {
    const lengths = new Map(interiorEdges.map(edge => [edge, distance(points[edge.a], points[edge.b])]));
    interiorEdges.sort((a,b) => lengths.get(b)! - lengths.get(a)!);
  }
  for (const edge of interiorEdges) {
    const edgeIds = [edge.a, ...edge.samples, edge.b];
    const [left,right] = edge.faces.map(id => {
      const {perimeter,center} = faceNodes[id];
      return [...perimeter.filter(node => !edgeIds.includes(node)),center];
    });
    const budget = edgeIds.length * (edgeIds.length - 1) / 2;
    const pairCount = left.length * right.length;
    if (crossingChecks + pairCount > maxCrossingChecks) {
      crossingsLimited = true;
      break;
    }
    crossingChecks += pairCount;
    const candidates = usefulCrossings(edgeIds, left, right, points);
    let added = 0;
    for (const candidate of candidates) {
      const key = edgeKey(candidate.from,candidate.to), previous = crossings.get(key);
      if (previous) {
        if (candidate.length < previous.length) crossings.set(key,candidate);
      } else if (added < budget && !neighbors[candidate.from].includes(candidate.to)) {
        crossings.set(key,candidate);
        added++;
      }
    }
  }
  for (const crossing of crossings.values()) connect(crossing.from,crossing.to,crossing.length);
  const {dist, prev} = dijkstraDistancesAndPrev({seedIndex: start, neighbors, weights});
  const finite = (value: number) => Number.isFinite(value * prepared.scale) ? value * prepared.scale : null;
  // The target is never included in the contour mesh or its range.
  const contourMesh = includeContourMesh ? {
    positions: points.slice(0, start + 1).flatMap(toWorld),
    values: Array.from(dist.subarray(0, start + 1), finite),
    indices: contourIndices,
  } : null;
  const bands = {
    values: prepared.vertexMap.map(id => finite(dist[id])), source: prepared.source,
    reduced, nodes: points.length, links, crossings: crossings.size, crossingChecks, crossingsLimited, contourMesh,
  };
  return {
    bands,
    query(point: Point) {
      const native = prepared.target(point);
      return {native, ...queryPreparedTarget(native)};
    },
  };

  // A target is a sink. Extend the saved shortest paths to the sink through its incident faces.
  function queryPreparedTarget(native: PreparedContinuousPath) {
    const target = normalize(native.target), targetSupport = support(native.request.target);
    let parent = -1, best = Infinity, attachedLinks = 0, sharesFace = false;
    const attach = (node: number) => {
      attachedLinks++;
      const candidate = dist[node] + distance(points[node], target);
      if (candidate < best) { best = candidate; parent = node; }
    };
    for (let faceIndex = 0; faceIndex < F.length; faceIndex++) {
      const face = F[faceIndex];
      if (!targetSupport.every(vertex => face.includes(vertex))) continue;
      const {perimeter,center} = faceNodes[faceIndex];
      for (const node of perimeter) attach(node);
      attach(center);
      sharesFace ||= sourceSupport.every(vertex => face.includes(vertex));
    }
    if (sharesFace) attach(start);
    const route = parent < 0 ? [] : reconstructPath(prev,start,parent);
    const path: Point[] = [];
    route.forEach((id,i) => {
      const crossing = i > 0 ? crossings.get(edgeKey(route[i-1],id)) : undefined;
      if (crossing) {
        const {edgeStart,edgeEnd,fraction} = crossing;
        path.push(toWorld(points[edgeStart].map((v,k) => v*(1-fraction)+points[edgeEnd][k]*fraction)));
      }
      path.push(toWorld(points[id]));
    });
    if (path.length) path.push(native.target);
    return {target:native.target,path,length:finite(best),attachedLinks};
  }
}

export function surfaceDistanceBands(mesh: SurfaceMeshData, source: Point, target: Point | null,
  detail: "balanced" | "fine" = "balanced", includeContourMesh = false, sampling: "adaptive" | "uniform" = "adaptive") {
  const prepared = prepareSurfaceDistanceBands(mesh,source,detail,includeContourMesh,sampling);
  const query = target ? prepared.query(target) : null;
  return {...prepared.bands,target:query?.target??null,path:query?.path??[],length:query?.length??null,
    nodes:prepared.bands.nodes+(query ? 1 : 0),links:prepared.bands.links+(query?.attachedLinks??0)};
}

/** In the developed two-face plane, insert an exact edge crossing when a route would otherwise detour via a sample. */
function usefulCrossings(edge: number[], left: number[], right: number[], points: number[][]): Crossing[] {
  const edgeStart = edge[0], edgeEnd = edge.at(-1)!;
  const origin = points[edgeStart], end = points[edgeEnd];
  const length = distance(origin,end);
  const axis = end.map((v,i) => (v - origin[i]) / length);
  const project = (id: number) => {
    const d = points[id].map((v,i) => v-origin[i]);
    const x = d[0]*axis[0] + d[1]*axis[1] + d[2]*axis[2];
    const height = Math.hypot(d[0]-x*axis[0],d[1]-x*axis[1],d[2]-x*axis[2]);
    return {id,x,height};
  };
  const samples: Crossing[] = [];
  const rightProjected = right.map(project);
  for (const a of left.map(project)) for (const b of rightProjected) {
    const across = a.height + b.height;
    if (!(across > 0)) continue;
    const t = (a.x*b.height + b.x*a.height)/(across*length);
    if (!(t > barycentricTolerance && t < 1-barycentricTolerance)) continue;
    const before = Math.floor(t * (edge.length-1)), after = before+1;
    // Points are already normalized, so squared terms stay in range.
    const via = (index: number) => {
      const x = index * (length / (edge.length - 1));
      return Math.sqrt((x-a.x)**2 + a.height**2) + Math.sqrt((x-b.x)**2 + b.height**2);
    };
    const sampled = Math.min(via(before),via(after));
    const crossingLength = Math.sqrt((a.x-b.x)**2 + across**2);
    const saving = sampled-crossingLength;
    if (saving > length*1e-10) {
      samples.push({from:a.id,to:b.id,length:crossingLength,edgeStart,edgeEnd,fraction:t,saving});
    }
  }
  return samples.sort((a,b) => b.saving-a.saving);
}
