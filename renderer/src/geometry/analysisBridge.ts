import { Box3, Vector3 } from "three";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { Vec3 } from "./types";
import type { SectionAreaProperties } from "./meshSectionRegions";
import { promoteGeometryToMesh } from "./meshPromotionContract";
import { evaluateGeometryMeshReadiness, type GeometryMeshReadinessReport } from "./meshReadiness";
import {geometryMeshPositionIdentities} from "./meshPositionIdentity";
import { SurfaceColorSpatial, surfaceBoundaryFitsVerificationLimits } from "./surfaceColorSpatial";

export type GeometryAnalysisSnapshot = {
  id: string;
  sourceObjectId: string;
  sourceObjectName: string;
  createdAt: number;
  mesh: SurfaceMeshData;
  readiness: GeometryMeshReadinessReport;
};

export type GeometryAnalysisBasicMetrics = {
  volume: number | null;
  volumeReason?: string;
  area: number;
  surfaceCentroid: Vec3 | null;
  centerOfMass: Vec3 | null;
  centerOfMassReason?: string;
  bounds: { min: [number, number, number]; max: [number, number, number] } | null;
};

type GeometryTopologyCounts = {
  vertexCount: number;
  edgeCount: number;
  faceCount: number;
  eulerCharacteristic: number;
  boundaryCount: number;
  manifold: boolean;
  boundaryEdgeCount: number;
  nonManifoldEdgeCount: number;
};
export type GeometryAnalysisTopologySummary=GeometryTopologyCounts & {geometric?:GeometryTopologyCounts};

export const SECTION_SIDE_VOLUMES_WITHHELD = "Section side volumes withheld.";
export const SECTION_VOLUME_OUTPUT_ID = { positive: "section-positive-volume", negative: "section-negative-volume" } as const;

export type GeometrySectionAnalysisSummary = {
  sectionLength: number;
  sectionEnclosedArea: number | null;
  sideVolumes?: { positive: number; negative: number } | { reason: string };
  areaProperties?: SectionAreaProperties;
  areaUnavailableReason?: string;
  faceAligned?: boolean;
};

export type GeometryAnalysisEligibility = {
  eligible: boolean;
  readiness: GeometryMeshReadinessReport;
  reason: string | null;
};

const boundaryKey = (a: number, b: number): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

const parseBoundaryKey = (key: string): [number, number] | null => {
  const split = key.split("|");
  if (split.length !== 2) return null;
  const a = Number(split[0]);
  const b = Number(split[1]);
  if (!Number.isInteger(a) || !Number.isInteger(b)) return null;
  return [a, b];
};

const meshBounds = (positions: ArrayLike<number>): { min: [number, number, number]; max: [number, number, number] } | null => {
  const count = Math.floor((positions?.length ?? 0) / 3);
  if (count <= 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  let finiteCount = 0;
  for (let i = 0; i < count; i += 1) {
    const p = i * 3;
    const x = Number(positions[p] ?? Number.NaN);
    const y = Number(positions[p + 1] ?? Number.NaN);
    const z = Number(positions[p + 2] ?? Number.NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    finiteCount += 1;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  if (finiteCount <= 0) return null;
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
};

type MeshTriangle = { a: number; b: number; c: number };

const enumerateTriangles = (
  mesh: Pick<SurfaceMeshData, "positions" | "indices">
): MeshTriangle[] => {
  const vertexCount = Math.floor((mesh.positions?.length ?? 0) / 3);
  if (vertexCount <= 0) return [];
  const indices = mesh.indices ?? null;
  const triCount = indices && indices.length >= 3 ? Math.floor(indices.length / 3) : Math.floor(vertexCount / 3);
  const out: MeshTriangle[] = [];
  for (let t = 0; t < triCount; t += 1) {
    const base = t * 3;
    const a = indices ? Number(indices[base]) : base;
    const b = indices ? Number(indices[base + 1]) : base + 1;
    const c = indices ? Number(indices[base + 2]) : base + 2;
    const validInts = Number.isInteger(a) && Number.isInteger(b) && Number.isInteger(c);
    const inRange = a >= 0 && b >= 0 && c >= 0 && a < vertexCount && b < vertexCount && c < vertexCount;
    const distinct = a !== b && b !== c && a !== c;
    if (!validInts || !inRange || !distinct) continue;
    out.push({ a, b, c });
  }
  return out;
};

export const formatGeometryAnalysisSnapshotId = (sequence: number): string =>
  `geometry-analysis-${String(Math.max(0, Math.floor(sequence))).padStart(5, "0")}`;

export const evaluateGeometryAnalysisEligibility = (mesh: SurfaceMeshData): GeometryAnalysisEligibility => {
  const readiness = evaluateGeometryMeshReadiness(mesh);
  const hasVertices = readiness.stats.vertexCount > 0;
  const hasFaces = readiness.stats.faceCount > 0;
  const hasFatal =
    !hasVertices ||
    !hasFaces ||
    readiness.checks.some(
      (check) =>
        check.status === "error" &&
        (check.id === "vertices_valid" || check.id === "faces_valid" || check.id === "degenerate_triangles")
    );
  if (!hasVertices) {
    return { eligible: false, readiness, reason: "No mesh vertices found for analysis." };
  }
  if (!hasFaces) {
    return { eligible: false, readiness, reason: "No valid mesh faces found for analysis." };
  }
  if (hasFatal) {
    return { eligible: false, readiness, reason: "Mesh validity failed. Fix invalid vertices/faces before analysis." };
  }
  return { eligible: true, readiness, reason: null };
};

export const createGeometryAnalysisSnapshot = (args: {
  mesh: SurfaceMeshData;
  sourceObjectId: string;
  sourceObjectName: string;
  snapshotSequence: number;
  createdAt?: number;
}): GeometryAnalysisSnapshot => {
  const promoted = promoteGeometryToMesh({
    mesh: args.mesh,
    sourceGeometryId: args.sourceObjectId,
    sourceOperationHistory: ["Geometry quick analysis snapshot"],
    promotionMode: "analysis_ready_mesh",
    createdAt: args.createdAt,
    labelOverride: `${args.sourceObjectName} analysis snapshot`,
  });
  return {
    id: formatGeometryAnalysisSnapshotId(args.snapshotSequence),
    sourceObjectId: args.sourceObjectId,
    sourceObjectName: args.sourceObjectName,
    createdAt: Number.isFinite(args.createdAt) ? Number(args.createdAt) : Date.now(),
    mesh: promoted.mesh,
    readiness: promoted.metadata.validityReport,
  };
};

export const ENCLOSED_VOLUME_WITHHELD = "Enclosed volume withheld:";
export const CENTER_OF_MASS_WITHHELD = "Center of mass withheld:";

function pointFromMoment(moment: Vec3, weight: number, origin: Vec3): Vec3 | null {
  if (!Number.isFinite(weight) || weight === 0) return null;
  const point = {
    x: origin.x + moment.x / weight,
    y: origin.y + moment.y / weight,
    z: origin.z + moment.z / weight,
  };
  return Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z) ? point : null;
}

type GeometrySolidMetrics = { volume: number; centerOfMass: Vec3 | null };
const MAX_COMPONENT_BOUNDS_CHECKS = 200_000;

export function integrateSolidTriangles(
  positions: SurfaceMeshData["positions"], triangles: readonly MeshTriangle[], origin: Vec3, withMoment: boolean,
): GeometrySolidMetrics | null {
  let signedVolume = 0;
  let absoluteTetraVolume = 0;
  const moment = { x: 0, y: 0, z: 0 };
  for (const { a, b, c } of triangles) {
    const ax = positions[a * 3] - origin.x;
    const ay = positions[a * 3 + 1] - origin.y;
    const az = positions[a * 3 + 2] - origin.z;
    const bx = positions[b * 3] - origin.x;
    const by = positions[b * 3 + 1] - origin.y;
    const bz = positions[b * 3 + 2] - origin.z;
    const cx = positions[c * 3] - origin.x;
    const cy = positions[c * 3 + 1] - origin.y;
    const cz = positions[c * 3 + 2] - origin.z;
    const tetraVolume = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    if (!Number.isFinite(tetraVolume)) return null;
    signedVolume += tetraVolume;
    if (withMoment) {
      // The signed tetrahedron has the local origin as its fourth vertex.
      absoluteTetraVolume += Math.abs(tetraVolume);
      moment.x += tetraVolume / 4 * (ax + bx + cx);
      moment.y += tetraVolume / 4 * (ay + by + cy);
      moment.z += tetraVolume / 4 * (az + bz + cz);
    }
  }
  if (!Number.isFinite(signedVolume)) return null;
  const roundoffLimit = absoluteTetraVolume * Number.EPSILON * 64;
  return {
    volume: Math.abs(signedVolume),
    centerOfMass: withMoment && Math.abs(signedVolume) > roundoffLimit
      ? pointFromMoment(moment, signedVolume, origin) : null,
  };
}

export function getDisjointSolidComponents(
  mesh: Pick<SurfaceMeshData, "positions" | "indices">,
  componentIds: Int32Array,
  componentCount: number,
  triangles: readonly MeshTriangle[] = enumerateTriangles(mesh),
): { components: { triangles: MeshTriangle[]; bounds: Box3 }[] } | { reason: string } {
  const { positions } = mesh;
  const components = Array.from({ length: componentCount }, () => ({
    triangles: [] as MeshTriangle[],
    bounds: new Box3(),
  }));
  const point = new Vector3();
  for (const triangle of triangles) {
    const { a, b, c } = triangle;
    const id = componentIds[a];
    if (id < 0 || componentIds[b] !== id || componentIds[c] !== id)
      return { reason: "The component boundaries could not be verified reliably." };
    const component = components[id];
    component.triangles.push(triangle);
    component.bounds.expandByPoint(point.fromArray(positions, a * 3));
    component.bounds.expandByPoint(point.fromArray(positions, b * 3));
    component.bounds.expandByPoint(point.fromArray(positions, c * 3));
  }

  // A strict gap along any axis certifies separation. A sweep skips X-separated pairs.
  components.sort((left, right) => left.bounds.min.x - right.bounds.min.x);
  let checks = 0;
  for (let i = 0; i < components.length; i++) {
    const bounds = components[i].bounds;
    for (let j = i + 1; j < components.length && components[j].bounds.min.x <= bounds.max.x; j++) {
      if (++checks > MAX_COMPONENT_BOUNDS_CHECKS)
        return { reason: "Component separation verification exceeded its limit." };
      if (bounds.intersectsBox(components[j].bounds))
        return { reason: "Closed component bounds touch or overlap. Their enclosed volumes cannot be combined reliably." };
    }
  }
  return { components };
}

function measureDisjointSolids(
  mesh: Pick<SurfaceMeshData, "positions" | "indices">, triangles: readonly MeshTriangle[],
  componentIds: Int32Array, componentCount: number, origin: Vec3,
): GeometrySolidMetrics | { reason: string } {
  const grouped = getDisjointSolidComponents(mesh, componentIds, componentCount, triangles);
  if ("reason" in grouped) return grouped;
  const { positions } = mesh;

  let volume = 0;
  const moment = { x: 0, y: 0, z: 0 };
  for (const component of grouped.components) {
    const solid = integrateSolidTriangles(positions, component.triangles, component.bounds.min, true);
    if (!solid?.centerOfMass) return { reason: "A component volume moment could not be measured reliably on this mesh." };
    volume += solid.volume;
    moment.x += solid.volume * (solid.centerOfMass.x - origin.x);
    moment.y += solid.volume * (solid.centerOfMass.y - origin.y);
    moment.z += solid.volume * (solid.centerOfMass.z - origin.z);
  }
  const centerOfMass = pointFromMoment(moment, volume, origin);
  return centerOfMass ? { volume, centerOfMass }
    : { reason: "The combined volume moment could not be measured reliably on this mesh." };
}

export const computeGeometryAnalysisBasicMetrics = (
  mesh: Pick<SurfaceMeshData, "positions" | "indices">,
  { verifyBoundary = false } = {},
): GeometryAnalysisBasicMetrics => {
  const triangles = enumerateTriangles(mesh);
  let area = 0;
  const surfaceMoment = { x: 0, y: 0, z: 0 };
  const positions = mesh.positions;
  const identities = geometryMeshPositionIdentities(mesh);
  const incidence = new Map<string, { count: number; orientation: number }>();
  let volumeEligible = positions.length % 3 === 0
    && triangles.length > 0 && triangles.length * 3 === (mesh.indices?.length ?? positions.length / 3);
  let firstFinitePoint: Vec3 | null = null;
  const vertexCount = Math.floor(positions.length / 3);
  for (let i = 0; i < vertexCount; i += 1) {
    const p = i * 3;
    const x = Number(positions[p] ?? Number.NaN);
    const y = Number(positions[p + 1] ?? Number.NaN);
    const z = Number(positions[p + 2] ?? Number.NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) { volumeEligible = false; continue; }
    firstFinitePoint ??= { x, y, z };
  }
  // Integrate in local coordinates to avoid translation-dependent cancellation.
  const origin = firstFinitePoint ?? { x: 0, y: 0, z: 0 };
  for (const tri of triangles) {
    const a3 = tri.a * 3;
    const b3 = tri.b * 3;
    const c3 = tri.c * 3;
    const abx = positions[b3] - positions[a3];
    const aby = positions[b3 + 1] - positions[a3 + 1];
    const abz = positions[b3 + 2] - positions[a3 + 2];
    const acx = positions[c3] - positions[a3];
    const acy = positions[c3 + 1] - positions[a3 + 1];
    const acz = positions[c3 + 2] - positions[a3 + 2];
    const crossX = aby * acz - abz * acy;
    const crossY = abz * acx - abx * acz;
    const crossZ = abx * acy - aby * acx;
    const triArea = 0.5 * Math.hypot(crossX, crossY, crossZ);
    if (Number.isFinite(triArea) && triArea > 0) {
      area += triArea;
      const weight = triArea / 3;
      surfaceMoment.x += weight * ((positions[a3] - origin.x) + (positions[b3] - origin.x) + (positions[c3] - origin.x));
      surfaceMoment.y += weight * ((positions[a3 + 1] - origin.y) + (positions[b3 + 1] - origin.y) + (positions[c3 + 1] - origin.y));
      surfaceMoment.z += weight * ((positions[a3 + 2] - origin.z) + (positions[b3 + 2] - origin.z) + (positions[c3 + 2] - origin.z));
    } else {
      volumeEligible = false;
    }
    for (const [a, b] of [[tri.a, tri.b], [tri.b, tri.c], [tri.c, tri.a]]) {
      const left = identities[a], right = identities[b];
      if (left === right) volumeEligible = false;
      const key = boundaryKey(left, right);
      const edge = incidence.get(key) ?? { count: 0, orientation: 0 };
      edge.count += 1;
      edge.orientation += left < right ? 1 : -1;
      incidence.set(key, edge);
    }
  }
  volumeEligible &&= [...incidence.values()].every(edge => edge.count === 2 && edge.orientation === 0);
  const invalidBoundary = "finite, nondegenerate, closed, consistently oriented manifold triangles are required.";
  let volumeReason = volumeEligible ? null : invalidBoundary;
  let boundary: SurfaceColorSpatial | null = null;
  if (!volumeReason && verifyBoundary) {
    if (!surfaceBoundaryFitsVerificationLimits(mesh)) {
      volumeReason = "Boundary verification exceeded its mesh-size limit. Reduce the display tessellation and try again.";
    } else {
      boundary = new SurfaceColorSpatial(mesh, { countComponents: true });
      if (!boundary.closedOriented) volumeReason = boundary.boundaryReason;
    }
  }

  let solid: GeometrySolidMetrics | null = null;
  if (!volumeReason) {
    if (boundary?.disconnectedComponentIds) {
      const combined = measureDisjointSolids(mesh, triangles, boundary.disconnectedComponentIds, boundary.componentCount, origin);
      if ("reason" in combined) volumeReason = combined.reason;
      else solid = combined;
    } else {
      solid = integrateSolidTriangles(positions, triangles, origin, verifyBoundary);
      if (!solid) volumeReason = invalidBoundary;
    }
  }
  const centerOfMassReason = verifyBoundary && solid && !solid.centerOfMass
    ? "The volume moment could not be measured reliably on this mesh." : null;
  return {
    volume: solid?.volume ?? null,
    ...(volumeReason ? { volumeReason: `${ENCLOSED_VOLUME_WITHHELD} ${volumeReason}` } : {}),
    area,
    surfaceCentroid: pointFromMoment(surfaceMoment, area, origin),
    centerOfMass: solid?.centerOfMass ?? null,
    ...(centerOfMassReason ? { centerOfMassReason: `${CENTER_OF_MASS_WITHHELD} ${centerOfMassReason}` } : {}),
    bounds: meshBounds(positions),
  };
};

const topologyForIdentities = (mesh: SurfaceMeshData,ids:Int32Array|null=null): GeometryTopologyCounts => {
  const vertexCount = ids?new Set(ids).size:Math.floor((mesh.positions?.length ?? 0) / 3);
  const triangles = enumerateTriangles(mesh).map(tri=>ids?{a:ids[tri.a],b:ids[tri.b],c:ids[tri.c]}:tri)
    .filter(tri=>tri.a!==tri.b&&tri.b!==tri.c&&tri.c!==tri.a);
  const edgeIncidence = new Map<string, number>();
  for (const tri of triangles) {
    const e0 = boundaryKey(tri.a, tri.b);
    const e1 = boundaryKey(tri.b, tri.c);
    const e2 = boundaryKey(tri.c, tri.a);
    edgeIncidence.set(e0, (edgeIncidence.get(e0) ?? 0) + 1);
    edgeIncidence.set(e1, (edgeIncidence.get(e1) ?? 0) + 1);
    edgeIncidence.set(e2, (edgeIncidence.get(e2) ?? 0) + 1);
  }
  let boundaryEdgeCount = 0;
  let nonManifoldEdgeCount = 0;
  const boundaryAdjacency = new Map<number, number[]>();
  for (const [edge, incidence] of edgeIncidence.entries()) {
    if (incidence === 1) {
      boundaryEdgeCount += 1;
      const parsed = parseBoundaryKey(edge);
      if (!parsed) continue;
      const [a, b] = parsed;
      const aNeighbors = boundaryAdjacency.get(a) ?? [];
      aNeighbors.push(b);
      boundaryAdjacency.set(a, aNeighbors);
      const bNeighbors = boundaryAdjacency.get(b) ?? [];
      bNeighbors.push(a);
      boundaryAdjacency.set(b, bNeighbors);
    } else if (incidence > 2) {
      nonManifoldEdgeCount += 1;
    }
  }
  const visited = new Set<number>();
  let boundaryCount = 0;
  for (const seed of boundaryAdjacency.keys()) {
    if (visited.has(seed)) continue;
    boundaryCount += 1;
    const queue = [seed];
    visited.add(seed);
    for (let q = 0; q < queue.length; q += 1) {
      const v = queue[q];
      const neighbors = boundaryAdjacency.get(v) ?? [];
      for (const n of neighbors) {
        if (visited.has(n)) continue;
        visited.add(n);
        queue.push(n);
      }
    }
  }
  const edgeCount = edgeIncidence.size;
  const faceCount = triangles.length;
  return {
    vertexCount,
    edgeCount,
    faceCount,
    eulerCharacteristic: vertexCount - edgeCount + faceCount,
    boundaryCount,
    manifold: nonManifoldEdgeCount === 0,
    boundaryEdgeCount,
    nonManifoldEdgeCount,
  };
};

export const computeGeometryAnalysisTopologySummary = (mesh:SurfaceMeshData):GeometryAnalysisTopologySummary=>({
  ...topologyForIdentities(mesh),geometric:topologyForIdentities(mesh,geometryMeshPositionIdentities(mesh)),
});

