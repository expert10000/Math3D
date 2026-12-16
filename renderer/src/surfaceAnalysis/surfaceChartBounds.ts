import type { CanonicalSurfaceDefinition, SurfaceAxisDomain, SurfaceDomain } from "./contracts";
import { presetMarkerMatches } from "./surfaceReportDifferential";
import { isFullTorusTurn } from "./liveSurfaceDefinition";

export type SurfaceChartDomain = Extract<SurfaceDomain, { kind: "graph" | "parameter" }>;

export type SurfaceChartBounds = {
  horizontalMin: number;
  horizontalMax: number;
  verticalMin: number;
  verticalMax: number;
  crossUSeam?: true;
};

export const SURFACE_PATCH_MESH_RESOLUTION = 64;

export const TORUS_U_SEAM_UNAVAILABLE = "Crossing the u seam requires a full-turn Torus u domain.";

export type TorusUSeamAvailability = "full-turn" | "trimmed" | null;

export function torusUSeamAvailability(definition: CanonicalSurfaceDefinition): TorusUSeamAvailability {
  if (definition.domain.kind !== "parameter" || !presetMarkerMatches(definition, "torus")) return null;
  const { u } = definition.domain;
  return u.periodic && isFullTorusTurn(u.min, u.max) ? "full-turn" : "trimmed";
}

export type SurfaceChartPatchMeshTopology = "disk" | "u-band" | "closed-torus";

const usesFullSourceTurn = (axis: SurfaceAxisDomain, source: SurfaceAxisDomain) =>
  source.periodic && axis.min === source.min && axis.max === source.max && isFullTorusTurn(source.min, source.max);

/** The only patch topologies supported by the measured Mesh handoff. */
export function torusChartPatchMeshTopology(
  definition: CanonicalSurfaceDefinition, patch: SurfaceDomain, crossesUSeam: boolean,
): SurfaceChartPatchMeshTopology | null {
  const { domain } = definition;
  if (domain.kind !== "parameter" || patch.kind !== "parameter" || !presetMarkerMatches(definition, "torus")) return null;
  const fullTurn = 2 * Math.PI * (1 - 16 * Number.EPSILON);
  const stitchU = !crossesUSeam && usesFullSourceTurn(patch.u, domain.u);
  if (stitchU && usesFullSourceTurn(patch.v, domain.v)) return "closed-torus";
  if (patch.v.max - patch.v.min >= fullTurn) return null;
  if (stitchU) return "u-band";
  return patch.u.max - patch.u.min < fullTurn ? "disk" : null;
}

/** Formula charts use the unstitched grid and its positive parameter winding. */
export function supportsFormulaChartPatchDisk({ representation, domain, orientation, source }: CanonicalSurfaceDefinition): boolean {
  if (representation !== "parametric" || domain.kind !== "parameter" || domain.u.periodic || domain.v.periodic ||
      orientation.convention !== "parameter-cross" || orientation.sign !== 1) return false;
  return ["x", "y", "z"].every((axis) => {
    const expression = source.expressions?.[axis];
    return !!expression && !expression.startsWith("preset:");
  });
}

export function surfaceChartPatchMeshGrid(topology: SurfaceChartPatchMeshTopology, resolution: number) {
  const stitchedU = topology !== "disk";
  const stitchedV = topology === "closed-torus";
  return { width: resolution + Number(!stitchedU), height: resolution + Number(!stitchedV), stitchedU, stitchedV };
}

/** Check the exact oriented triangles produced by the chart grid, including stitched seams. */
export function matchesSurfaceChartPatchIndices(indices: Uint32Array, resolution: number, width: number, height: number): boolean {
  const cells = resolution ** 2;
  if (indices.length !== 6 * cells) return false;
  for (let cell = 0; cell < cells; cell++) {
    const column = cell % resolution;
    const row = Math.floor(cell / resolution);
    const start = row * width, next = ((row + 1) % height) * width;
    const right = (column + 1) % width;
    const a = start + column, b = start + right, c = next + column, d = next + right;
    const offset = 6 * cell;
    if (indices[offset] !== a || indices[offset + 1] !== b || indices[offset + 2] !== d ||
        indices[offset + 3] !== a || indices[offset + 4] !== d || indices[offset + 5] !== c) return false;
  }
  return true;
}

export function surfaceChartAxes(domain: SurfaceChartDomain) {
  return domain.kind === "graph"
    ? { horizontal: { ...domain.x, label: "x" }, vertical: { ...domain.y, label: "y" } }
    : { horizontal: { ...domain.u, label: "u" }, vertical: { ...domain.v, label: "v" } };
}

export function surfaceChartBoundsErrors(domain: SurfaceChartDomain, bounds: SurfaceChartBounds, canCrossU = false) {
  const { horizontal, vertical } = surfaceChartAxes(domain);
  const rangeError = (value: number, axis: SurfaceAxisDomain) => {
    if (!Number.isFinite(value)) return "Enter a finite number.";
    if (value < axis.min || value > axis.max) return `Enter a value between ${axis.min} and ${axis.max}.`;
  };
  const orderError = (min: number, max: number) => min >= max ? "Maximum must be greater than minimum." : undefined;
  const uError = () => {
    if (!bounds.crossUSeam) return orderError(bounds.horizontalMin, bounds.horizontalMax);
    if (!canCrossU || domain.kind !== "parameter") return TORUS_U_SEAM_UNAVAILABLE;
    if (bounds.horizontalMax >= bounds.horizontalMin) return "u end must be less than u start when crossing the seam.";
    if (bounds.horizontalMax + (horizontal.max - horizontal.min) <= bounds.horizontalMin) {
      return "Enter endpoints with a positive interval across the seam.";
    }
  };
  return {
    horizontalMin: rangeError(bounds.horizontalMin, horizontal),
    horizontalMax: rangeError(bounds.horizontalMax, horizontal) ?? uError(),
    verticalMin: rangeError(bounds.verticalMin, vertical),
    verticalMax: rangeError(bounds.verticalMax, vertical) ?? orderError(bounds.verticalMin, bounds.verticalMax),
  };
}

export function restrictSurfaceChartDomain(domain: SurfaceChartDomain, bounds: SurfaceChartBounds, canCrossU = false): SurfaceChartDomain {
  const problem = Object.values(surfaceChartBoundsErrors(domain, bounds, canCrossU)).find(Boolean);
  if (problem) throw new Error(problem);
  const trimAxis = (axis: SurfaceAxisDomain, min: number, max: number) =>
    min === axis.min && max === axis.max ? axis : { ...axis, min, max, periodic: false };
  return domain.kind === "graph"
    ? { kind: "graph", x: trimAxis(domain.x, bounds.horizontalMin, bounds.horizontalMax),
      y: trimAxis(domain.y, bounds.verticalMin, bounds.verticalMax) }
    : { kind: "parameter", u: trimAxis(domain.u, bounds.horizontalMin,
      bounds.crossUSeam ? bounds.horizontalMax + (domain.u.max - domain.u.min) : bounds.horizontalMax),
      v: trimAxis(domain.v, bounds.verticalMin, bounds.verticalMax) };
}
