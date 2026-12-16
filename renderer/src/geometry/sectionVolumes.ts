import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { boundaryPositionKey, SurfaceColorSpatial } from "./surfaceColorSpatial";
import { computeMeshSection, type MeshSectionResult, type SectionPlane } from "./meshSection";
import { getDisjointSolidComponents, integrateSolidTriangles } from "./analysisBridge";
import { triangulateSectionCap } from "./meshSectionRegions";
import type { Vec3 } from "./types";

export type SectionSide = "positive" | "negative";

type QualifiedSolid = { mesh: SurfaceMeshData };
type Unavailable = { reason: string };

export type SectionSolid = QualifiedSolid | Unavailable;
type SectionVolumeSource = SectionSolid | { components: (QualifiedSolid & { volume: number })[] };
export type SectionSideMeasurement = SectionVolumeResult | {
  volume: Record<SectionSide, number>;
  componentCount: number;
};
export type SectionVolumeResult = Unavailable | {
  volume: Record<SectionSide, number>;
  sourceWinding: 1 | -1;
  shell: Record<SectionSide, Float32Array>;
  cap: NonNullable<ReturnType<typeof triangulateSectionCap>>;
};

const SIDES = ["positive", "negative"] as const;
const MAX_VERTICES = 30_000;
const MAX_TRIANGLES = 30_000;

export function qualifySectionSolid(mesh: SurfaceMeshData): SectionSolid;
export function qualifySectionSolid(mesh: SurfaceMeshData, allowSeparateSolids: true): SectionVolumeSource;
export function qualifySectionSolid(mesh: SurfaceMeshData, allowSeparateSolids = false): SectionVolumeSource {
  const count = mesh.positions.length / 3;
  const triangleCount = (mesh.indices?.length ?? count) / 3;
  if (!Number.isInteger(count) || !Number.isInteger(triangleCount) || triangleCount < 4)
    return { reason: "Side volumes require a closed triangle mesh." };
  if (count > MAX_VERTICES || triangleCount > MAX_TRIANGLES)
    return { reason: "This display mesh exceeds the limit for side volumes. Reduce its tessellation and try again." };
  const spatial = new SurfaceColorSpatial(mesh, { countComponents: true });
  if (!spatial.closedOriented)
    return { reason: `Side volumes are unavailable. ${spatial.boundaryReason}` };
  if (spatial.componentCount !== 1 && (!allowSeparateSolids || !spatial.disconnectedComponentIds))
    return { reason: "This operation requires one connected solid boundary." };
  // Clip from the same vertex identities used to qualify the boundary. This closes render seams
  // such as periodic UV edges without enlarging the verification tolerance.
  const positions = mesh.positions.slice();
  const representative = new Map<string, number>();
  for (let i = 0; i < positions.length; i += 3) {
    const key = boundaryPositionKey(positions[i], positions[i + 1], positions[i + 2], spatial.epsilon);
    const first = representative.get(key);
    if (first === undefined) representative.set(key, i);
    else for (let axis = 0; axis < 3; axis++) positions[i + axis] = positions[first + axis];
  }
  if (!spatial.disconnectedComponentIds) return { mesh: { ...mesh, positions } };
  const grouped = getDisjointSolidComponents(mesh, spatial.disconnectedComponentIds, spatial.componentCount);
  if ("reason" in grouped) return grouped;
  const components: { mesh: SurfaceMeshData; volume: number }[] = [];
  for (const { triangles, bounds } of grouped.components) {
    const metrics = integrateSolidTriangles(positions, triangles, bounds.min, true);
    if (!metrics?.centerOfMass) return { reason: "A component volume could not be measured reliably." };
    const vertices: number[] = [], indices: number[] = [];
    const vertexMap = new Map<number, number>();
    for (const { a, b, c } of triangles) {
      for (const vertex of [a, b, c]) {
        let local = vertexMap.get(vertex);
        if (local === undefined) {
          local = vertices.length / 3;
          vertexMap.set(vertex, local);
          vertices.push(positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]);
        }
        indices.push(local);
      }
    }
    components.push({
      mesh: { label: mesh.label, source: mesh.source, positions: Float32Array.from(vertices), indices: Uint32Array.from(indices) },
      volume: metrics.volume,
    });
  }
  return { components };
}

type PlanePoint = { x: number; y: number; z: number; distance: number };

function edgeCut(a: PlanePoint, b: PlanePoint): PlanePoint {
  // Always interpolate in the same direction so adjacent faces share identical cut points.
  if (a.distance > b.distance) [a, b] = [b, a];
  const t = a.distance / (a.distance - b.distance);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, distance: 0 };
}

function clipTriangle(triangle: PlanePoint[], sign: number): PlanePoint[] {
  const polygon: PlanePoint[] = [];
  for (let i = 0; i < 3; i++) {
    const a = triangle[i], b = triangle[(i + 1) % 3];
    if (sign * a.distance >= 0) polygon.push(a);
    if ((a.distance < 0 && b.distance > 0) || (a.distance > 0 && b.distance < 0)) polygon.push(edgeCut(a, b));
  }
  return polygon;
}

const tetrahedronSixVolume = (a: Vec3, b: Vec3, c: Vec3) =>
  a.x * (b.y * c.z - b.z * c.y) + a.y * (b.z * c.x - b.x * c.z) + a.z * (b.x * c.y - b.y * c.x);

function validSectionPlane({ origin, normal }: SectionPlane, tolerance: number): boolean {
  return [origin.x, origin.y, origin.z, normal.x, normal.y, normal.z, tolerance].every(Number.isFinite) &&
    Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) <= 1e-12 && tolerance > 0;
}

export function measureSectionSideVolumes(
  source: SectionVolumeSource, plane: SectionPlane, section: MeshSectionResult, tolerance: number,
): SectionSideMeasurement {
  if (!("components" in source)) return measureSectionVolumes(source, plane, section, tolerance);
  if (!validSectionPlane(plane, tolerance))
    return { reason: "Side volumes require a valid section plane." };

  const volume = { positive: 0, negative: 0 };
  const { origin, normal } = plane;
  for (const component of source.components) {
    const { mesh } = component;
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const distance = (mesh.positions[i] - origin.x) * normal.x +
        (mesh.positions[i + 1] - origin.y) * normal.y + (mesh.positions[i + 2] - origin.z) * normal.z;
      min = Math.min(min, distance);
      max = Math.max(max, distance);
    }
    if (!Number.isFinite(min) || !Number.isFinite(max))
      return { reason: "A component could not be classified against the section plane." };
    if (min > tolerance) volume.positive += component.volume;
    else if (max < -tolerance) volume.negative += component.volume;
    else {
      const cut = measureSectionVolumes(component, plane, computeMeshSection(mesh, plane, tolerance), tolerance);
      if ("reason" in cut) return cut;
      volume.positive += cut.volume.positive;
      volume.negative += cut.volume.negative;
    }
  }

  return { volume, componentCount: source.components.length };
}

export function measureSectionVolumes(
  source: SectionSolid,
  plane: SectionPlane,
  section: MeshSectionResult,
  tolerance: number,
): SectionVolumeResult {
  if ("reason" in source) return source;
  if (section.areaUnavailableReason) return { reason: section.areaUnavailableReason };
  if (section.area === null || section.area <= 0 || !section.closed || section.faceAligned)
    return { reason: "Side volumes require a clean plane crossing through the solid." };

  const cap = triangulateSectionCap(section.regions);
  if (!cap) return { reason: "The section cap could not be triangulated reliably." };
  if (!validSectionPlane(plane, tolerance))
    return { reason: "Side volumes require a valid section plane." };

  const { origin, normal } = plane;
  const { positions, indices } = source.mesh;
  const count = positions.length / 3;
  const points = Array.from({ length: count }, (_, i) => {
    const x = positions[i * 3] - origin.x, y = positions[i * 3 + 1] - origin.y, z = positions[i * 3 + 2] - origin.z;
    const distance = x * normal.x + y * normal.y + z * normal.z;
    return { x, y, z, distance };
  });
  const snapped = points.map(p => Math.abs(p.distance) > tolerance ? p : {
    x: p.x - p.distance * normal.x, y: p.y - p.distance * normal.y, z: p.z - p.distance * normal.z, distance: 0,
  });

  let whole = 0, absoluteSum = 0;
  const volume = { positive: 0, negative: 0 };
  const shell: Record<SectionSide, number[]> = { positive: [], negative: [] };
  for (let i = 0; i < (indices?.length ?? count); i += 3) {
    const a = indices ? indices[i] : i, b = indices ? indices[i + 1] : i + 1, c = indices ? indices[i + 2] : i + 2;
    const original = tetrahedronSixVolume(points[a], points[b], points[c]);
    whole += original;
    absoluteSum += Math.abs(original);
    const triangle = [snapped[a], snapped[b], snapped[c]];
    for (const side of SIDES) {
      const ring = clipTriangle(triangle, side === "positive" ? 1 : -1);
      for (let n = 1; n + 1 < ring.length; n++) {
        const [p, q, r] = [ring[0], ring[n], ring[n + 1]];
        // The hole-aware cap lies in the plane through the local origin, so its tetrahedral volume is zero.
        volume[side] += tetrahedronSixVolume(p, q, r);
        for (const v of [p, q, r]) shell[side].push(v.x + origin.x, v.y + origin.y, v.z + origin.z);
      }
    }
  }

  // Check conservation before publishing either half. Near-plane snapping is bounded by the section tolerance.
  const numericalTolerance = absoluteSum * 1e-8 + section.area * tolerance * 12;
  const winding = Math.sign(whole);
  if (![whole, volume.positive, volume.negative, numericalTolerance].every(Number.isFinite) ||
      volume.positive * winding <= 0 || volume.negative * winding <= 0 ||
      Math.abs(volume.positive + volume.negative - whole) > numericalTolerance)
    return { reason: "The cut could not be measured reliably on this display mesh." };

  return {
    volume: { positive: Math.abs(volume.positive) / 6, negative: Math.abs(volume.negative) / 6 },
    sourceWinding: winding > 0 ? 1 : -1,
    shell: { positive: Float32Array.from(shell.positive), negative: Float32Array.from(shell.negative) },
    cap,
  };
}
