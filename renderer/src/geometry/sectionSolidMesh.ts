import { ShapeUtils, Vector2 } from "three";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeMeshTopologyInspector } from "../mesh/topologyInspector";
import { computeGeometryAnalysisBasicMetrics } from "./analysisBridge";
import { computeMeshSection, type MeshSectionResult, type SectionPlane } from "./meshSection";
import { measureSectionVolumes, qualifySectionSolid, type SectionSide, type SectionVolumeResult } from "./sectionVolumes";

type Triangle = [number, number, number];
type Point = [number, number, number];
type Edge = { from: number; to: number; count: number };
export type SectionMeshBuffers = { positions: Float32Array; indices: Uint32Array };

export function splitSolidAtPlane(mesh: SurfaceMeshData, plane: SectionPlane, tolerance: number, solid = qualifySectionSolid(mesh)):
  { pieces: Record<SectionSide, SectionMeshBuffers>; volumes: Record<SectionSide, number> } | { reason: string } {
  if ("reason" in solid) return solid;
  const section = computeMeshSection(mesh, plane, tolerance);
  if (!section.polylines.length || section.faceAligned) {
    return { reason: "The construction plane must cross the interior of the body." };
  }
  const volumes = measureSectionVolumes(solid, plane, section, tolerance);
  if ("reason" in volumes) return volumes;
  const positive = buildSectionSolidMesh(volumes, section, plane, "positive", tolerance);
  if ("reason" in positive) return positive;
  const negative = buildSectionSolidMesh(volumes, section, plane, "negative", tolerance);
  if ("reason" in negative) return negative;
  return { pieces: { positive: positive.buffers, negative: negative.buffers }, volumes: volumes.volume };
}

const UNMATCHED_SEAM = "Could not match the cap to every edge of the cut rim. No mesh was created.";
const MAX_RIM_COMPARISONS = 1_000_000;
const edgeKey = (a: number, b: number) => a < b ? `${a}|${b}` : `${b}|${a}`;
const pointAt = (buffer: ArrayLike<number>, index: number): Point => [buffer[3 * index], buffer[3 * index + 1], buffer[3 * index + 2]];
const pointKey = (point: Point) => point.map(Math.fround).join(",");
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const cross = (a: Point, b: Point, c: Point): Point => [
  (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
  (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
];

function boundaryEdges(triangles: Triangle[]) {
  const edges = new Map<string, Edge>();
  for (const [a, b, c] of triangles) {
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const key = edgeKey(from, to), edge = edges.get(key);
      if (!edge) edges.set(key, { from, to, count: 1 });
      else if (edge.count !== 1 || edge.from === from) return null;
      else edge.count++;
    }
  }
  return new Map([...edges].filter(([, edge]) => edge.count === 1));
}

function straightRimChain(chain: number[], positions: number[], tolerance: number) {
  const a = pointAt(positions, chain[0]), b = pointAt(positions, chain[chain.length - 1]);
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], norm = x * x + y * y + z * z;
  let previous = 0;
  for (const id of chain.slice(1, -1)) {
    const p = pointAt(positions, id);
    const t = ((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / norm;
    if (!Number.isFinite(t) || t <= previous || t >= 1 ||
        distance(p, [a[0] + t * x, a[1] + t * y, a[2] + t * z]) > tolerance) return false;
    previous = t;
  }
  return true;
}

export function buildSectionSolidMesh(
  result: SectionVolumeResult,
  section: MeshSectionResult,
  plane: SectionPlane,
  side: SectionSide,
  tolerance: number,
): { buffers: SectionMeshBuffers } | { reason: string } {
  if ("reason" in result) return result;
  const reject = () => ({ reason: UNMATCHED_SEAM });
  const shell = result.shell[side], positions: number[] = [];
  if (!shell.length || shell.length % 9 || !Number.isFinite(tolerance) || tolerance <= 0) return reject();
  const indicesByPoint = new Map<string, number>();
  const indexPoint = (point: Point) => {
    const key = pointKey(point), known = indicesByPoint.get(key);
    if (known !== undefined) return known;
    const index = positions.length / 3;
    indicesByPoint.set(key, index);
    positions.push(...point.map(Math.fround));
    return index;
  };
  const walls: Triangle[] = [];
  for (let i = 0; i < shell.length / 3; i += 3) {
    const a = pointAt(shell, i), b = pointAt(shell, i + 1), c = pointAt(shell, i + 2);
    if (![...a, ...b, ...c].every(Number.isFinite)) return reject();
    if (Math.hypot(...cross(a, b, c)) === 0) continue;
    const triangle: Triangle = [indexPoint(a), indexPoint(b), indexPoint(c)];
    if (result.sourceWinding === -1) [triangle[1], triangle[2]] = [triangle[2], triangle[1]];
    walls.push(triangle);
  }
  const rim = boundaryEdges(walls);
  if (!rim?.size) return reject();
  const rimVertices = new Set([...rim.values()].flatMap(({ from, to }) => [from, to]));

  const { cap } = result;
  const rimMatches: number[] = [], matched = new Set<number>();
  let comparisons = 0;
  for (let i = 0; i < cap.positions.length / 3; i++) {
    const point = pointAt(cap.positions, i);
    let id = indicesByPoint.get(pointKey(point));
    if (id === undefined || !rimVertices.has(id)) {
      id = undefined;
      // The display cap is derived separately in Float64. Only an unambiguous nearby rim vertex may match.
      for (const candidate of rimVertices) {
        if (++comparisons > MAX_RIM_COMPARISONS) return reject();
        if (distance(point, pointAt(positions, candidate)) > tolerance) continue;
        if (id !== undefined) return reject();
        id = candidate;
      }
    }
    if (id === undefined || matched.has(id)) return reject();
    rimMatches.push(id);
    matched.add(id);
  }
  if (matched.size !== rimVertices.size) return reject();

  // Make collinear segments explicit before triangulating, then restore them to the cap.
  let start = 0;
  const chains = new Map<string, number[]>();
  const consumed = new Set<string>();
  const regions: { ids: number[]; projected: Vector2[] }[][] = [];
  for (const { outer, holes } of section.regions) {
    const rings: typeof regions[number] = [];
    for (const ring of [outer, ...holes]) {
      const ids = rimMatches.slice(start, start + ring.points.length);
      start += ring.points.length;
      const anchors = ids.flatMap((_, i) => {
        const previous = ids[(i + ids.length - 1) % ids.length], next = ids[(i + 1) % ids.length];
        return straightRimChain([previous, ids[i], next], positions, tolerance) ? [] : [i];
      });
      if (anchors.length < 3) return reject();
      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i], b = anchors[(i + 1) % anchors.length];
        const chain = a < b ? ids.slice(a, b + 1) : [...ids.slice(a), ...ids.slice(0, b + 1)];
        const key = edgeKey(chain[0], chain[chain.length - 1]);
        if (chains.has(key) || !straightRimChain(chain, positions, tolerance)) return reject();
        const firstWallEdge = rim.get(edgeKey(chain[0], chain[1]));
        if (firstWallEdge?.from === chain[0]) chain.reverse();
        for (let j = 1; j < chain.length; j++) {
          const rimKey = edgeKey(chain[j - 1], chain[j]), wallEdge = rim.get(rimKey);
          if (!wallEdge || wallEdge.from !== chain[j] || consumed.has(rimKey)) return reject();
          consumed.add(rimKey);
        }
        chains.set(key, chain);
      }
      rings.push({ ids: anchors.map(i => ids[i]), projected: anchors.map(i => ring.projected[i]) });
    }
    regions.push(rings);
  }
  if (start !== rimMatches.length || consumed.size !== rim.size) return reject();

  const { normal } = plane;
  const facing = side === "positive" ? -1 : 1;
  let capTriangles: Triangle[] | null = null;
  // A hole bridge can line up with a boundary edge in one projection. Try a few planar rotations
  // and accept only a triangulation whose boundary matches every independently qualified rim chain.
  for (const angle of [0.371, 0.919, 0]) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const candidate: Triangle[] = [];
    let area = 0;
    for (const rings of regions) {
      const ids = rings.flatMap(ring => ring.ids);
      const [outer, ...holes] = rings.map(ring => ring.projected.map(({ x, y }) => new Vector2(cos * x - sin * y, sin * x + cos * y)));
      for (const face of ShapeUtils.triangulateShape(outer, holes)) {
        const [a, b, c] = face.map(i => ids[i]);
        const [x, y, z] = cross(pointAt(positions, a), pointAt(positions, b), pointAt(positions, c));
        const alignment = x * normal.x + y * normal.y + z * normal.z;
        if (!Number.isFinite(alignment) || alignment === 0) {
          area = NaN;
          break;
        }
        area += Math.abs(alignment) / 2;
        candidate.push(facing * alignment > 0 ? [a, b, c] : [a, c, b]);
      }
    }
    const boundary = boundaryEdges(candidate);
    const expectedArea = section.area ?? 0;
    if (!boundary || boundary.size !== chains.size || !Number.isFinite(area) ||
        Math.abs(area - expectedArea) > Math.max(expectedArea * 1e-6, tolerance ** 2) ||
        [...boundary].some(([key, { from }]) => chains.get(key)?.[0] !== from)) continue;
    capTriangles = candidate;
    break;
  }
  if (!capTriangles) return reject();

  const triangles = walls.slice();
  for (const triangle of capTriangles) {
    const polygon: number[] = [];
    for (let i = 0; i < 3; i++) {
      const a = triangle[i], b = triangle[(i + 1) % 3];
      polygon.push(...(chains.get(edgeKey(a, b))?.slice(0, -1) ?? [a]));
    }
    if (polygon.length === 3) triangles.push(triangle);
    else {
      // A fan from inside the original triangle retains every straight boundary segment.
      const [a, b, c] = triangle.map(id => pointAt(positions, id));
      const center = indexPoint([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
      for (let i = 0; i < polygon.length; i++) triangles.push([center, polygon[i], polygon[(i + 1) % polygon.length]]);
    }
  }

  const buffers = { positions: Float32Array.from(positions), indices: Uint32Array.from(triangles.flat()) };
  const topology = computeMeshTopologyInspector(buffers, { rowLimit: 4, itemLimit: 4 });
  const measured = computeGeometryAnalysisBasicMetrics(buffers).volume;
  const expected = result.volume[side];
  if (!topology?.watertight || !topology.orientationConsistent || measured === null ||
      Math.abs(measured - expected) > Math.max(expected * 1e-6, (section.area ?? 0) * tolerance * 2))
    return { reason: "The capped half did not pass closed-mesh and volume checks. No mesh was created." };
  return { buffers };
}
