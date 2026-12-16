import type { SurfaceMeshData, SurfaceMeshSource } from "../mesh/surfaceMesh";
import type { CanonicalSurfaceDefinition, SurfaceDerivedMeshPayload } from "./contracts";
import { compactDerivedSurfaceMesh, createDerivedSurfaceMeshPayload, type DerivedSurfaceMeshRecord } from "./derivedSurfaceMesh";
import type { SurfaceChartPatchMesh } from "./surfaceConvergence";
import { evaluateSurfaceReportDifferential, presetMarkerMatches, representedNumericPreset } from "./surfaceReportDifferential";

export const MEASURED_CHART_PATCH_MESH_METHOD = "measured-chart-patch";

export function measuredChartPatchMeshSummary({ identity }: DerivedSurfaceMeshRecord): string | undefined {
  if (identity.tessellation.method !== MEASURED_CHART_PATCH_MESH_METHOD) return;
  const { horizontalMin, horizontalMax, verticalMin, verticalMax, crossUSeam, crossVSeam, intervals, stitchedU, stitchedV } = identity.tessellation.settings;
  const u = crossUSeam ? `u start ${horizontalMin} → end ${horizontalMax} (crosses u seam)` : `u [${horizontalMin}, ${horizontalMax}]`;
  const stitched = stitchedV === true ? " · u and v seams stitched" : stitchedU === true ? " · u seam stitched" : "";
  const v = crossVSeam ? "v start " + verticalMin + " → end " + verticalMax + " (crosses v seam)" : "v [" + verticalMin + ", " + verticalMax + "]";
  return u + " · " + v + " · " + intervals + " intervals per axis" + stitched;
}

export function createMeasuredChartPatchMesh(definition: CanonicalSurfaceDefinition, mesh: SurfaceChartPatchMesh, meshId?: string) {
  const { bounds, resolution, positions, indices, parameterCoordinates, stitchedU, stitchedV } = mesh;
  const label = `${definition.identity.label} · measured chart patch`;
  const payload = createDerivedSurfaceMeshPayload({
    definition, label, meshId, vertexCount: positions.length / 3, faceCount: indices.length / 3,
    method: MEASURED_CHART_PATCH_MESH_METHOD, backend: { id: "native" }, state: "frozen-snapshot",
    settings: { ...bounds, crossUSeam: !!bounds.crossUSeam, intervals: resolution,
      ...(stitchedU ? { stitchedU } : {}), ...(stitchedV ? { stitchedV } : {}) },
    correspondence: { parameterCoordinates },
  });
  return { label, payload, record: compactDerivedSurfaceMesh(payload, label, "frozen"), geometry: { positions, indices } };
}

/** Only the live built-in Torus has a certified evaluator for this handoff. */
export function measuredTorusPatchVertexParameter(
  definition: CanonicalSurfaceDefinition,
  payload: SurfaceDerivedMeshPayload,
  vertexIndex: number | null,
): readonly [number, number] | null {
  const { identity, correspondence } = payload;
  if (identity.tessellation.method !== MEASURED_CHART_PATCH_MESH_METHOD ||
      identity.source.key !== definition.identity.key || !presetMarkerMatches(definition, "torus") ||
      vertexIndex === null || !Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= payload.vertexCount ||
      correspondence.parameterCoordinates?.length !== payload.vertexCount * 2) return null;
  const u = correspondence.parameterCoordinates[2 * vertexIndex];
  const v = correspondence.parameterCoordinates[2 * vertexIndex + 1];
  return Number.isFinite(u) && Number.isFinite(v) ? [u, v] : null;
}

export function evaluateMeasuredTorusPatchVertex(
  definition: CanonicalSurfaceDefinition,
  parameter: readonly [number, number],
) {
  const evaluate = representedNumericPreset(definition);
  if (!evaluate || !presetMarkerMatches(definition, "torus")) return null;
  const differential = evaluateSurfaceReportDifferential({ definition, parameter, position: evaluate(...parameter) });
  return differential?.masks.valid && differential.jet && differential.normal ? {
    differential, parameter,
  } : null;
}

export type SurfaceMeshHandoffRole = "live" | "snapshot" | "detached";

export type SurfaceMeshGeometry = {
  positions: ArrayLike<number>;
  indices: ArrayLike<number> | null | undefined;
  normals?: ArrayLike<number> | null;
};

export const derivedSurfaceMeshRole = (record: DerivedSurfaceMeshRecord): SurfaceMeshHandoffRole =>
  record.identity.state === "frozen-snapshot" ? "snapshot"
    : record.identity.state === "detached" ? "detached"
      : "live";

export const createDerivedSurfaceMeshSource = (
  record: DerivedSurfaceMeshRecord,
  payload: SurfaceDerivedMeshPayload,
  units: Extract<SurfaceMeshSource, { kind: "derivedSurface" }>["units"] = {
    length: "scene-unit", area: "scene-unit²", gaussianCurvature: "scene-unit⁻²", meanCurvature: "scene-unit⁻¹",
  },
): Extract<SurfaceMeshSource, { kind: "derivedSurface" }> => ({
  kind: "derivedSurface",
  role: derivedSurfaceMeshRole(record),
  state: record.identity.state,
  meshId: record.identity.meshId,
  meshRevision: record.identity.meshRevision,
  sourceSurfaceId: record.identity.source.surfaceId,
  sourceSurfaceRevision: record.identity.source.surfaceRevision,
  sourceSurfaceLabel: record.identity.source.label,
  sourceRepresentation: record.identity.sourceRepresentation,
  tessellationMethod: record.identity.tessellation.method,
  backendId: record.identity.backend.id,
  correspondenceId: payload.correspondenceId,
  createdAt: record.identity.createdAt,
  units: { ...units },
});

export const createSurfaceMeshForHandoff = (args: {
  record: DerivedSurfaceMeshRecord;
  payload: SurfaceDerivedMeshPayload;
  geometry: SurfaceMeshGeometry;
  label?: string;
  units?: Extract<SurfaceMeshSource, { kind: "derivedSurface" }>["units"];
}): SurfaceMeshData => {
  const parameterCoordinates = args.payload.correspondence.parameterCoordinates;
  const hasCompleteUvs = parameterCoordinates?.length === args.record.vertexCount * 2 &&
    Array.from(parameterCoordinates).every(Number.isFinite);
  return {
    label: args.label ?? `${args.record.identity.source.label} · ${derivedSurfaceMeshRole(args.record)} mesh`,
    positions: Float32Array.from(args.geometry.positions),
    indices: args.geometry.indices ? Uint32Array.from(args.geometry.indices) : null,
    normals: args.geometry.normals ? Float32Array.from(args.geometry.normals) : null,
    uvs: hasCompleteUvs ? Float32Array.from(parameterCoordinates!) : null,
    source: createDerivedSurfaceMeshSource(args.record, args.payload, args.units),
  };
};

export const isDerivedSurfaceMesh = (mesh: SurfaceMeshData | null | undefined): boolean =>
  mesh?.source.kind === "derivedSurface";

export const derivedSurfaceMeshIsIndependent = (mesh: SurfaceMeshData | null | undefined): boolean =>
  mesh?.source.kind === "derivedSurface" && (mesh.source.role === "snapshot" || mesh.source.role === "detached");

export const derivedSurfaceMeshMatchesRecord = (
  mesh: SurfaceMeshData,
  record: DerivedSurfaceMeshRecord,
): boolean => mesh.source.kind === "derivedSurface" &&
  mesh.source.meshId === record.identity.meshId &&
  mesh.source.meshRevision === record.identity.meshRevision &&
  mesh.source.sourceSurfaceId === record.identity.source.surfaceId &&
  mesh.source.sourceSurfaceRevision === record.identity.source.surfaceRevision;
