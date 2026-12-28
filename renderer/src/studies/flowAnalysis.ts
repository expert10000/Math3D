import { computeMeshQualityReport, type MeshQualityReport } from "../mesh/meshQualityReport";
import { meshFingerprint, type Handoff } from "./meshHandoff";
import type { refine } from "./meshRefinement";

export type RefinedMesh = ReturnType<typeof refine>;
export const flowSteps = [
  { id: "geometry", label: "Geometry" },
  { id: "mesh", label: "Mesh" },
  { id: "analysis", label: "Analysis" },
] as const;
export type FlowStage = (typeof flowSteps)[number]["id"];

export type StudyFields = {
  fingerprint: string;
  quality: MeshQualityReport;
  curvature: MeshDifferentialGeometryResult;
};
export function analyzePreview(source: Handoff, output: RefinedMesh, native?: StudyFields | null) {
  const fingerprint = meshFingerprint(output.mesh);
  const matching =
    native?.fingerprint === fingerprint &&
    native.quality.faceCount === output.metrics.faces &&
    native.quality.vertexCount === output.metrics.vertices &&
    native.curvature.H.length === output.metrics.vertices
      ? native
      : null;
  const quality = matching?.quality ?? computeMeshQualityReport(output.mesh, { maxListedDefects: 64 });
  if (quality.faceCount !== output.parents.length || quality.faceCount !== output.metrics.faces)
    throw Error("Preview triangle mapping changed. Rebuild the patch.");
  const refs = {
    sourceId: source.id,
    revision: source.revision,
    source: source.fingerprint,
    preview: fingerprint,
    unit: "u",
  };
  let worst = 0;
  const angles = quality.fields.face.minimumAngleDeg;
  for (let i = 1; i < angles.length; i++) if (angles[i] < angles[worst]) worst = i;
  const { mean, peak } = surfaceCurvature(output, matching?.curvature);
  const route = source.route;
  if (route && route.fingerprint !== source.fingerprint)
    throw Error("The applied tube has moved or changed. Rebuild the connection.");
  const comparison = route ? routeComparison(output, route, mean) : null;
  return { fromWorkspace: !!matching, refs, quality, worst, mean, peak, comparison };
}

import {
  computeMeshDifferentialGeometry,
  type MeshDifferentialGeometryResult,
  MESH_CURVATURE_WARNING as flag,
} from "../mesh/meshDifferentialGeometry";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
type Point = { x: number; y: number; z: number };
type Sweep = {
  mesh: SurfaceMeshData;
  profile: { area: number; rings: number[][][] };
  path: {
    length: number;
    stations: number[];
    frame(s: number): { point(x: number[]): number[]; tangent: number[] };
  };
};
export type RouteInfo = ReturnType<typeof describeRoute>;

export function routeWallStation(route: RouteInfo, parentFace: number) {
  const index = route.station[parentFace];
  return index == null ? null : {
    index, wall: parentFace < route.samples.length * route.stride ? "Outer" as const : "Inner" as const,
  };
}

// The loft bridges the outer rows in order and the inner rows in reverse,
// with an annulus at each end. Each bridge has two triangles per profile edge.
export function describeRoute({ mesh, profile, path }: Sweep, radius: number) {
  const n = profile.rings[0].length,
    rows = path.stations.length;
  if (!mesh.indices || mesh.indices.length !== 12 * rows * n || !(radius > 0))
    throw Error("Unexpected route topology.");
  const samples = path.stations.slice(1).map((end, k) => {
    const start = path.stations[k],
      s = (start + end) / 2,
      frame = path.frame(s);
    const a = path.frame(start).tangent,
      b = path.frame(end).tangent;
    const bend = Math.hypot(...a.map((v, i) => v - b[i])) > 1e-8;
    const lines = profile.rings.map((loop) =>
      [...loop, loop[0]].map((p) => {
        const [x, y, z] = frame.point(p);
        return { x, y, z } as Point;
      }),
    );
    return { start, end, s, lines, bend, kappa: bend ? 1 / radius : 0 };
  });
  const station = Array.from({ length: mesh.indices.length / 3 }, (_, face) => {
    const bridge = Math.floor(face / (2 * n));
    return bridge === rows - 1 || bridge === 2 * rows - 1
      ? null
      : bridge < rows - 1
        ? bridge
        : 2 * rows - 2 - bridge;
  });
  return {
    stride: 2 * n,
    fingerprint: meshFingerprint(mesh),
    samples,
    station,
    area: profile.area,
    length: path.length,
    ideal: profile.area * path.length,
  };
}

function surfaceCurvature(output: RefinedMesh, field = computeMeshDifferentialGeometry(output.mesh)) {
  const invalid = flag.BOUNDARY | flag.NON_MANIFOLD | flag.DEGENERATE | flag.INCONSISTENT_ORIENTATION;
  let peak: number | null = null,
    max = -1;
  const mean = output.inspection.faces.map((tri, i) => {
    if (
      !field ||
      tri.some((v) => !field.validMask[v] || field.warningMask[v] & invalid || !Number.isFinite(field.H[v]))
    )
      return null;
    const value = tri.reduce((sum, v) => sum + Math.abs(field.H[v]), 0) / 3;
    if (value > max) {
      peak = i;
      max = value;
    }
    return value;
  });
  return { mean, peak: peak as number | null };
}
function routeComparison(output: RefinedMesh, route: RouteInfo, mean: (number | null)[]) {
  const best = route.samples.map(() => -1);
  const byFace = output.parents.map((parent, i) => {
    const j = route.station[parent];
    if (j !== null && (best[j] === -1 || (mean[i] ?? -1) > (mean[best[j]] ?? -1))) best[j] = i;
    return j;
  });
  const pick = (bend: boolean) =>
    best.reduce(
      (k, v, j) => (route.samples[j].bend === bend && (k < 0 || (mean[v] ?? -1) > (mean[k] ?? -1)) ? v : k),
      -1,
    );
  const error = output.metrics.volume === null ? null : output.metrics.volume - route.ideal;
  return { best, byFace, straight: pick(false), bend: pick(true), error, route };
}

// A repaired connection has a new triangle layout. Preserve the wall and profile
// edge, and use the nearest normalized station of the same kind on the new route.
export function remapStation(old: RouteInfo, next: RouteInfo, parent: number) {
  const index = old.station[parent];
  if (index === undefined || old.stride !== next.stride)
    throw Error("Pick a new section on the repaired tube.");
  const bridge = Math.floor(parent / old.stride),
    offset = parent % old.stride;
  if (index === null)
    return (
      (bridge === old.samples.length ? next.samples.length : 2 * next.samples.length + 1) * next.stride +
      offset
    );
  const sample = old.samples[index];
  let distance = Infinity,
    match = -1;
  next.samples.forEach((v, i) => {
    const d = Math.abs(sample.s / old.length - v.s / next.length);
    if (v.bend === sample.bend && d < distance) {
      match = i;
      distance = d;
    }
  });
  if (match < 0) throw Error("No matching section. Select a new tube patch.");
  const newBridge = bridge < old.samples.length ? match : 2 * next.samples.length - match;
  return newBridge * next.stride + offset;
}
