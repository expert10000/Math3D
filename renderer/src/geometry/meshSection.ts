import { Vector2 } from "three";
import type { Vec3 } from "./types";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { classifySectionRegions, measureSectionRegionAreaProperties, type SectionRegion } from "./meshSectionRegions";
import { computeGeometryAnalysisBasicMetrics } from "./analysisBridge";

export type SectionPlanePreset = "xy" | "yz" | "xz" | "custom";

export type SectionPlane = {
  origin: Vec3;
  normal: Vec3;
};

export type SectionPolyline = {
  points: Vec3[];
  closed: boolean;
  length: number;
  area: number | null;
};

export type MeshSectionResult = {
  polylines: SectionPolyline[];
  closedPolygons: Vec3[][];
  segmentCount: number;
  curveLength: number;
  area: number | null;
  areaUnavailableReason: string | null;
  regions: SectionRegion[];
  closed: boolean;
  equivalentRadius: number | null;
  faceAligned: boolean;
};

type Segment = {
  a: Vec3;
  b: Vec3;
  followsMeshEdge: boolean;
};

const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const scale = (v: Vec3, s: number): Vec3 => ({ x: v.x * s, y: v.y * s, z: v.z * s });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const len = (v: Vec3): number => Math.hypot(v.x, v.y, v.z);
const dist = (a: Vec3, b: Vec3): number => len(sub(a, b));

const normalize = (v: Vec3): Vec3 | null => {
  const l = len(v);
  if (!Number.isFinite(l) || l <= 1e-12) return null;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};

const edgeIntersections = (
  p0: Vec3,
  d0: number,
  p1: Vec3,
  d1: number,
  epsilon: number
): Vec3[] => {
  const out: Vec3[] = [];
  const on0 = Math.abs(d0) <= epsilon;
  const on1 = Math.abs(d1) <= epsilon;
  if (on0 && on1) {
    out.push(p0, p1);
    return out;
  }
  if (on0) {
    out.push(p0);
    return out;
  }
  if (on1) {
    out.push(p1);
    return out;
  }
  if (d0 * d1 > 0) return out;
  const t = d0 / (d0 - d1);
  if (!Number.isFinite(t)) return out;
  out.push(add(p0, scale(sub(p1, p0), t)));
  return out;
};

const dedupePoints = (points: Vec3[], tolerance: number): Vec3[] => {
  const result: Vec3[] = [];
  for (const p of points) {
    if (result.some((q) => dist(p, q) <= tolerance)) continue;
    result.push(p);
  }
  return result;
};

const farthestPair = (points: Vec3[]): [Vec3, Vec3] | null => {
  if (points.length < 2) return null;
  let best: [Vec3, Vec3] | null = null;
  let bestD = -1;
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const d = dist(points[i], points[j]);
      if (d > bestD) {
        bestD = d;
        best = [points[i], points[j]];
      }
    }
  }
  return best;
};

const keyOfPoint = (p: Vec3, tolerance: number): string => {
  const inv = 1 / Math.max(tolerance, 1e-12);
  return `${Math.round(p.x * inv)}|${Math.round(p.y * inv)}|${Math.round(p.z * inv)}`;
};

const planeBasis = (normal: Vec3): { u: Vec3; v: Vec3 } => {
  const ref = Math.abs(normal.z) < 0.95 ? ({ x: 0, y: 0, z: 1 } as Vec3) : ({ x: 0, y: 1, z: 0 } as Vec3);
  const u = normalize(cross(ref, normal)) ?? { x: 1, y: 0, z: 0 };
  const v = normalize(cross(normal, u)) ?? { x: 0, y: 1, z: 0 };
  return { u, v };
};

const areaOnPlane = (points: Vec3[], project: (point: Vec3) => { x: number; y: number }): number => {
  const ring = points.map(project);
  let twiceArea = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    twiceArea += a.x * b.y - a.y * b.x;
  }
  return Math.abs(twiceArea) * 0.5;
};

const polylineLength = (points: Vec3[], closed: boolean): number => {
  if (points.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) sum += dist(points[i - 1], points[i]);
  if (closed) sum += dist(points[points.length - 1], points[0]);
  return sum;
};

const buildPolylinesFromSegments = (segments: Segment[], origin: Vec3, tolerance: number) => {
  const vertices = new Map<string, { point: Vec3; edges: number[] }>();
  const edges: { a: string; b: string; followsMeshEdge: boolean }[] = [];
  const edgeIndexByKey = new Map<string, number>();
  let overlaps = false;
  for (const segment of segments) {
    const a = keyOfPoint(sub(segment.a, origin), tolerance), b = keyOfPoint(sub(segment.b, origin), tolerance);
    if (a === b) continue;
    const edgeKey = a < b ? `${a}:${b}` : `${b}:${a}`;
    const existing = edgeIndexByKey.get(edgeKey);
    if (existing !== undefined) {
      // Both incident triangles can contribute the same on-plane mesh edge.
      overlaps ||= !edges[existing].followsMeshEdge || !segment.followsMeshEdge;
      continue;
    }
    const index = edges.length;
    edgeIndexByKey.set(edgeKey, index);
    edges.push({ a, b, followsMeshEdge: segment.followsMeshEdge });
    for (const [key, point] of [[a, segment.a], [b, segment.b]] as const) {
      const vertex = vertices.get(key);
      if (vertex) vertex.edges.push(index);
      else vertices.set(key, { point, edges: [index] });
    }
  }

  const used = new Uint8Array(edges.length);
  const polylines: Vec3[][] = [];
  const walk = (start: string, firstEdge: number) => {
    const points = [vertices.get(start)!.point];
    let key = start, index: number | undefined = firstEdge;
    while (index !== undefined && !used[index]) {
      used[index] = 1;
      const edge: typeof edges[number] = edges[index];
      key = edge.a === key ? edge.b : edge.a;
      const vertex = vertices.get(key)!;
      points.push(vertex.point);
      if (key === start || vertex.edges.length !== 2) break;
      index = vertex.edges.find(candidate => !used[candidate]);
    }
    polylines.push(points);
  };
  let branches = false;
  for (const [key, vertex] of vertices) {
    if (vertex.edges.length === 2) continue;
    branches ||= vertex.edges.length > 2;
    for (const index of vertex.edges) if (!used[index]) walk(key, index);
  }
  for (let index = 0; index < edges.length; index++) if (!used[index]) walk(edges[index].a, index);
  return { polylines, segmentCount: edges.length, branches, overlaps };
};

function extractFaceAlignedBoundary(
  faces: readonly (readonly [Vec3, Vec3, Vec3])[],
  contacts: Segment[],
  normal: Vec3,
  tolerance: number,
  snap: (point: Vec3) => Vec3,
) {
  const edges = new Map<string, { segment: Segment; count: number }>();
  const edgeKey = (a: Vec3, b: Vec3) => {
    const x = `${a.x},${a.y},${a.z}`, y = `${b.x},${b.y},${b.z}`;
    return x < y ? `${x}:${y}` : `${y}:${x}`;
  };
  let winding = 0, area = 0;
  for (const face of faces) {
    const [a, b, c] = face.map(snap);
    const twiceArea = dot(cross(sub(b, a), sub(c, a)), normal);
    const sign = Math.sign(twiceArea);
    if (!Number.isFinite(twiceArea) || Math.abs(twiceArea) <= tolerance ** 2 ||
      (winding !== 0 && winding !== sign)) return null;
    winding = sign;
    area += Math.abs(twiceArea) / 2;
    for (const [left, right] of [[a, b], [b, c], [c, a]]) {
      const key = edgeKey(left, right);
      const edge = edges.get(key);
      if (edge) edge.count++;
      else edges.set(key, { segment: { a: left, b: right, followsMeshEdge: true }, count: 1 });
    }
  }
  const boundary = new Map<string, Segment>();
  for (const [key, { segment, count }] of edges) {
    if (count === 1) boundary.set(key, segment);
    else if (count !== 2) return null;
  }
  // An unrelated edge contact would make this more than a face-aligned section.
  const contactKeys = new Set(contacts.map(({ a, b }) => edgeKey(a, b)));
  if (!boundary.size || boundary.size !== contactKeys.size ||
    [...contactKeys].some(key => !boundary.has(key))) return null;
  return { segments: [...boundary.values()], area };
}

export const computeMeshSection = (
  mesh: Pick<SurfaceMeshData, "positions" | "indices">,
  plane: SectionPlane,
  tolerance = 1e-6
): MeshSectionResult => {
  const normal = normalize(plane.normal) ?? { x: 0, y: 0, z: 1 };
  const epsilon = Math.max(1e-9, tolerance);
  const positions = mesh.positions;
  const vertexCount = Math.floor((positions.length ?? 0) / 3);
  const indices = mesh.indices ?? null;
  const faceCount = indices ? Math.floor(indices.length / 3) : Math.floor(vertexCount / 3);

  const getPoint = (idx: number): Vec3 => {
    const i = idx * 3;
    return {
      x: Number(positions[i] ?? 0),
      y: Number(positions[i + 1] ?? 0),
      z: Number(positions[i + 2] ?? 0),
    };
  };

  const signedDistance = (p: Vec3): number => dot(sub(p, plane.origin), normal);
  const { u, v } = planeBasis(normal);
  const project = (p: Vec3) => {
    const local = sub(p, plane.origin);
    return new Vector2(dot(local, u), dot(local, v));
  };
  const snapToPlane = (p: Vec3) => sub(p, scale(normal, signedDistance(p)));

  const segments: Segment[] = [];
  const coplanarFaces: [Vec3, Vec3, Vec3][] = [];
  let positiveSide = false, negativeSide = false, nonFinite = false;
  for (let f = 0; f < faceCount; f += 1) {
    const base = f * 3;
    const ia = indices ? Number(indices[base]) : base;
    const ib = indices ? Number(indices[base + 1]) : base + 1;
    const ic = indices ? Number(indices[base + 2]) : base + 2;
    if (
      !Number.isInteger(ia) ||
      !Number.isInteger(ib) ||
      !Number.isInteger(ic) ||
      ia < 0 ||
      ib < 0 ||
      ic < 0 ||
      ia >= vertexCount ||
      ib >= vertexCount ||
      ic >= vertexCount
    ) {
      continue;
    }
    if (ia === ib || ib === ic || ic === ia) continue;

    const a = getPoint(ia);
    const b = getPoint(ib);
    const c = getPoint(ic);
    const da = signedDistance(a);
    const db = signedDistance(b);
    const dc = signedDistance(c);
    if (![da, db, dc].every(Number.isFinite)) {
      nonFinite = true;
      continue;
    }
    positiveSide ||= Math.max(da, db, dc) > epsilon;
    negativeSide ||= Math.min(da, db, dc) < -epsilon;
    const onPlane = [da, db, dc].filter(d => Math.abs(d) <= epsilon).length;
    if (onPlane === 3) {
      coplanarFaces.push([a, b, c]);
      continue;
    }
    if ((da > epsilon && db > epsilon && dc > epsilon) || (da < -epsilon && db < -epsilon && dc < -epsilon)) {
      continue;
    }
    const candidates = dedupePoints(
      [
        ...edgeIntersections(a, da, b, db, epsilon),
        ...edgeIntersections(b, db, c, dc, epsilon),
        ...edgeIntersections(c, dc, a, da, epsilon),
      ],
      epsilon * 2
    );
    const pair = farthestPair(candidates);
    if (!pair) continue;
    const [p0, p1] = pair;
    if (dist(p0, p1) <= epsilon * 4) continue;
    segments.push({ a: snapToPlane(p0), b: snapToPlane(p1), followsMeshEdge: onPlane === 2 });
  }

  const hasCoplanarFaces = coplanarFaces.length > 0;
  let aligned: ReturnType<typeof extractFaceAlignedBoundary> = null;
  let alignmentReason: string | null = null;
  if (hasCoplanarFaces && !nonFinite) {
    if (positiveSide && negativeSide) {
      alignmentReason = "Section area is unavailable because the plane both crosses the mesh and overlaps a face.";
    } else {
      const { volume } = computeGeometryAnalysisBasicMetrics(mesh);
      if (volume === null || volume <= 0 || (!positiveSide && !negativeSide)) {
        alignmentReason = "Face-aligned section area requires a closed, consistently wound mesh.";
      } else {
        aligned = extractFaceAlignedBoundary(coplanarFaces, segments, normal, epsilon, snapToPlane);
        if (!aligned) alignmentReason = "Section area is unavailable because the coplanar faces or contacts do not form a clean boundary.";
      }
    }
  }
  const graph = buildPolylinesFromSegments(aligned?.segments ?? segments, plane.origin, epsilon * 6);
  const polylines: SectionPolyline[] = graph.polylines.map((points) => {
    const closed = points.length >= 4 && points[0] === points[points.length - 1];
    const clean = closed ? points.slice(0, -1) : points;
    return { points: clean, closed, length: polylineLength(clean, closed), area: closed ? areaOnPlane(clean, project) : null };
  });
  const closedPolygons = polylines.filter(poly => poly.closed).map(poly => poly.points);
  const curveLength = polylines.reduce((sum, poly) => sum + poly.length, 0);
  const allClosed = polylines.length > 0 && polylines.every(poly => poly.closed);
  const reason = alignmentReason ?? (nonFinite ? "Section area is unavailable because the mesh has non-finite coordinates."
    : graph.branches || graph.overlaps ? "Section area is unavailable because boundaries touch, branch or overlap."
    : polylines.some(poly => !poly.closed) ? "Section area is unavailable because the boundary is open." : null);
  const unavailable = (areaUnavailableReason: string) => ({ area: null, regions: [], areaUnavailableReason });
  const regions = reason ? unavailable(reason) : classifySectionRegions(polylines, project, epsilon * 2);
  // Compare the footprint with the original patch. This also rejects nested or overlapping patches
  // whose boundary alone could be misread as a hole.
  const material = aligned && regions.area !== null &&
    Math.abs(regions.area - aligned.area) > Math.max(epsilon ** 2, aligned.area * 1e-8)
    ? unavailable("Section area is unavailable because the coplanar faces do not match the filled boundary.") : regions;
  return {
    ...material, polylines, closedPolygons, segmentCount: graph.segmentCount, curveLength, closed: allClosed,
    faceAligned: aligned !== null && material.area !== null,
    equivalentRadius: material.area !== null && material.area > 0 ? Math.sqrt(material.area / Math.PI) : null,
  };
};

export function measureMeshSectionAreaProperties(section: MeshSectionResult, plane: SectionPlane) {
  if (section.area === null || section.area <= 0) return null;
  const normal = normalize(plane.normal);
  if (!normal) return null;
  const { u, v } = planeBasis(normal);
  return measureSectionRegionAreaProperties(section.regions, (a, b) =>
    add(plane.origin, add(scale(u, a), scale(v, b))));
}

function sectionVectorFromParameters(value: unknown): Vec3 | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [x, y, z] = value;
  return [x, y, z].every(Number.isFinite) ? { x, y, z } : null;
}

export function sectionPlaneFromMeasurementParameters(parameters: Readonly<Record<string, unknown>>): SectionPlane | null {
  const origin = sectionVectorFromParameters(parameters.planeOrigin);
  const normal = sectionVectorFromParameters(parameters.planeNormal);
  return origin && normal && normalize(normal) ? { origin, normal } : null;
}

export function sectionControlsForWorldPlane(
  plane: SectionPlane,
  center: Vec3,
): { normal: Vec3; offset: number } | null {
  const normal = normalize(plane.normal);
  if (!normal) return null;
  const offset = dot(sub(plane.origin, center), normal);
  return Number.isFinite(offset) ? { normal, offset } : null;
}

export const sectionPlaneNormalFromPreset = (
  preset: SectionPlanePreset,
  customNormal: Vec3
): Vec3 => {
  if (preset === "xy") return { x: 0, y: 0, z: 1 };
  if (preset === "yz") return { x: 1, y: 0, z: 0 };
  if (preset === "xz") return { x: 0, y: 1, z: 0 };
  return normalize(customNormal) ?? { x: 0, y: 0, z: 1 };
};
