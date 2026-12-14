import { ShapeUtils, Vector2 } from "three";
import type { Vec3 } from "./types";

type SectionRing = { points: Vec3[]; projected: Vector2[]; area: number };
export type SectionRegion = { outer: SectionRing; holes: SectionRing[] };

type Bounds = { minX: number; maxX: number; minY: number; maxY: number };
type BoundaryEdge = Bounds & { a: Vector2; b: Vector2; ring: number; index: number; count: number };
const MAX_SECTION_CHECKS = 1_000_000;
const WORKLOAD_LIMIT = "Section area is unavailable because the boundary exceeds the verification limit.";
const AMBIGUOUS = "Section area is unavailable because the boundaries touch, cross or overlap.";

const orientation = (a: Vector2, b: Vector2, p: Vector2, tolerance: number) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const cross = dx * (p.y - a.y) - dy * (p.x - a.x);
  return Math.abs(cross) <= tolerance * Math.hypot(dx, dy) ? 0 : Math.sign(cross);
};

const within = (p: Vector2, box: Bounds, tolerance: number) =>
  p.x >= box.minX - tolerance && p.x <= box.maxX + tolerance &&
  p.y >= box.minY - tolerance && p.y <= box.maxY + tolerance;

function edgesIntersect(left: BoundaryEdge, right: BoundaryEdge, tolerance: number) {
  if (left.ring === right.ring) {
    // Neighbors may share an endpoint. Reject only if one doubles back along the other.
    if ((left.index + 1) % left.count === right.index)
      return orientation(left.a, left.b, right.b, tolerance) === 0 &&
        (within(right.b, left, tolerance) || within(left.a, right, tolerance));
    if ((right.index + 1) % right.count === left.index)
      return edgesIntersect(right, left, tolerance);
  }
  const a = orientation(left.a, left.b, right.a, tolerance);
  const b = orientation(left.a, left.b, right.b, tolerance);
  const c = orientation(right.a, right.b, left.a, tolerance);
  const d = orientation(right.a, right.b, left.b, tolerance);
  return a * b < 0 && c * d < 0 ||
    a === 0 && within(right.a, left, tolerance) || b === 0 && within(right.b, left, tolerance) ||
    c === 0 && within(left.a, right, tolerance) || d === 0 && within(left.b, right, tolerance);
}

function contains(ring: Vector2[], point: Vector2) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < a.x + (point.y - a.y) * (b.x - a.x) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}

export function classifySectionRegions(
  loops: { points: Vec3[]; area: number | null }[],
  project: (point: Vec3) => Vector2,
  tolerance: number,
): { regions: SectionRegion[]; area: number | null; areaUnavailableReason: string | null } {
  const reject = (reason: string) => ({ regions: [], area: null, areaUnavailableReason: reason });
  if (loops.some(loop => loop.area === null || !Number.isFinite(loop.area) || loop.area <= tolerance ** 2))
    return reject("Section area is unavailable because a boundary is degenerate.");

  const edges: BoundaryEdge[] = [];
  const rings = loops.map(({ points, area }, ring) => {
    const projected = points.map(project);
    const bounds: Bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    for (let index = 0; index < projected.length; index++) {
      const a = projected[index], b = projected[(index + 1) % projected.length];
      const edge = { a, b, ring, index, count: projected.length,
        minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
      edges.push(edge);
      bounds.minX = Math.min(bounds.minX, edge.minX);
      bounds.maxX = Math.max(bounds.maxX, edge.maxX);
      bounds.minY = Math.min(bounds.minY, edge.minY);
      bounds.maxY = Math.max(bounds.maxY, edge.maxY);
    }
    return { points, area: area!, projected, bounds };
  }).sort((a, b) => b.area - a.area);

  let checks = 0;
  edges.sort((a, b) => a.minX - b.minX);
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i];
    for (let j = i + 1; j < edges.length && edges[j].minX <= a.maxX + tolerance; j++) {
      if (++checks > MAX_SECTION_CHECKS) return reject(WORKLOAD_LIMIT);
      const b = edges[j];
      if (a.maxY + tolerance >= b.minY && b.maxY + tolerance >= a.minY && edgesIntersect(a, b, tolerance))
        return reject(AMBIGUOUS);
    }
  }

  const regions: SectionRegion[] = [];
  const depth: number[] = [];
  const regionByRing = new Map<number, SectionRegion>();
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    let parent = -1;
    // Rings are sorted largest first. The first container in reverse order is the immediate parent.
    for (let j = i - 1; j >= 0; j--) {
      if (++checks > MAX_SECTION_CHECKS) return reject(WORKLOAD_LIMIT);
      const candidate = rings[j];
      if (!within(ring.projected[0], candidate.bounds, tolerance)) continue;
      checks += candidate.projected.length;
      if (checks > MAX_SECTION_CHECKS) return reject(WORKLOAD_LIMIT);
      if (contains(candidate.projected, ring.projected[0])) { parent = j; break; }
    }
    depth[i] = parent < 0 ? 0 : depth[parent] + 1;
    if (depth[i] % 2 === 0) {
      const region = { outer: ring, holes: [] };
      regions.push(region);
      regionByRing.set(i, region);
    } else {
      regionByRing.get(parent)!.holes.push(ring);
    }
  }
  const area = regions.reduce((sum, { outer, holes }) =>
    sum + outer.area - holes.reduce((total, hole) => total + hole.area, 0), 0);
  return { regions, area, areaUnavailableReason: null };
}

export type SectionAreaProperties = {
  centroid: Vec3;
  principalMoments: readonly [minimum: number, maximum: number];
};

export const SECTION_AREA_PROPERTIES_UNAVAILABLE = "The section centroid and area moments could not be measured reliably.";

type RingAreaIntegral = {
  area: number;
  u: number;
  v: number;
  uu: number;
  uv: number;
  vv: number;
};

function integrateRingArea(ring: SectionRing, reference: Vector2): RingAreaIntegral | null {
  const { projected } = ring;
  const origin = projected[0];
  let twiceArea = 0, firstU = 0, firstV = 0;
  let secondUU = 0, secondUV = 0, secondVV = 0;
  // Integrate in each ring's own frame to limit cancellation on translated contours.
  for (let i = 0; i < projected.length; i++) {
    const a = projected[i], b = projected[(i + 1) % projected.length];
    const u = a.x - origin.x, v = a.y - origin.y;
    const s = b.x - origin.x, t = b.y - origin.y;
    const cross = u * t - s * v;
    twiceArea += cross;
    firstU += (u + s) * cross;
    firstV += (v + t) * cross;
    secondUU += (u * u + u * s + s * s) * cross;
    secondUV += (2 * u * v + u * t + s * v + 2 * s * t) * cross;
    secondVV += (v * v + v * t + t * t) * cross;
  }
  if (!Number.isFinite(twiceArea) || twiceArea === 0) return null;
  const area = Math.abs(twiceArea) / 2;
  const u = firstU / (3 * twiceArea), v = firstV / (3 * twiceArea);
  const winding = Math.sign(twiceArea);
  return {
    area,
    u: origin.x - reference.x + u,
    v: origin.y - reference.y + v,
    uu: winding * secondUU / 12 - area * u * u,
    uv: winding * secondUV / 24 - area * u * v,
    vv: winding * secondVV / 12 - area * v * v,
  };
}

export function measureSectionRegionAreaProperties(
  regions: readonly SectionRegion[],
  unproject: (u: number, v: number) => Vec3,
): SectionAreaProperties | null {
  const reference = regions[0]?.outer.projected[0];
  if (!reference) return null;
  const boundaries = regions.flatMap(({ outer, holes }) => [
    { ring: outer, sign: 1 },
    ...holes.map(ring => ({ ring, sign: -1 })),
  ]);
  const integrals: (RingAreaIntegral & { sign: number })[] = [];
  let area = 0, firstU = 0, firstV = 0;
  for (const { ring, sign } of boundaries) {
    const integral = integrateRingArea(ring, reference);
    if (!integral) return null;
    const signedArea = sign * integral.area;
    area += signedArea;
    firstU += signedArea * integral.u;
    firstV += signedArea * integral.v;
    integrals.push({ ...integral, sign });
  }
  if (!Number.isFinite(area) || area <= 0) return null;

  const centerU = firstU / area, centerV = firstV / area;
  let uu = 0, uv = 0, vv = 0, momentScale = 0;
  // Shift each ring's central moments to the material centroid before combining.
  for (const integral of integrals) {
    const u = integral.u - centerU, v = integral.v - centerV;
    const shiftUU = integral.area * u * u, shiftVV = integral.area * v * v;
    uu += integral.sign * (integral.uu + shiftUU);
    uv += integral.sign * (integral.uv + integral.area * u * v);
    vv += integral.sign * (integral.vv + shiftVV);
    momentScale += Math.abs(integral.uu) + Math.abs(integral.vv) + shiftUU + shiftVV;
  }
  // Principal area moments are the eigenvalues of the symmetric in-plane inertia tensor.
  const mean = (uu + vv) / 2;
  const spread = Math.hypot((uu - vv) / 2, uv);
  const minimum = mean - spread, maximum = mean + spread;
  const centroid = unproject(reference.x + centerU, reference.y + centerV);
  if (!Number.isFinite(maximum) || !(minimum > 64 * Number.EPSILON * momentScale) ||
    ![centroid.x, centroid.y, centroid.z].every(Number.isFinite)) return null;
  return { centroid, principalMoments: [minimum, maximum] };
}

export function triangulateSectionCap(regions: readonly SectionRegion[]) {
  const positions: number[] = [], indices: number[] = [];
  for (const { outer, holes } of regions) {
    const projected = [outer, ...holes].flatMap(ring => ring.projected);
    const triangles = ShapeUtils.triangulateShape(outer.projected.slice(), holes.map(hole => hole.projected.slice()));
    const area = outer.area - holes.reduce((sum, hole) => sum + hole.area, 0);
    const capArea = triangles.reduce((sum, triangle) =>
      sum + Math.abs(ShapeUtils.area(triangle.map(index => projected[index]))), 0);
    if (!triangles.length || !Number.isFinite(capArea) || Math.abs(capArea - area) > area * 1e-7) return null;
    const base = positions.length / 3;
    for (const ring of [outer, ...holes]) {
      for (const p of ring.points) positions.push(p.x, p.y, p.z);
    }
    for (const [a, b, c] of triangles) indices.push(base + a, base + b, base + c);
  }
  return indices.length ? { positions, indices } : null;
}
