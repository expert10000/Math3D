import type { CanonicalSurfaceDefinition, SurfaceAxisDomain, SurfaceDomain } from "./contracts";
import { presetMarkerMatches } from "./surfaceReportDifferential";

export type SurfaceChartDomain = Extract<SurfaceDomain, { kind: "graph" | "parameter" }>;

export type SurfaceChartBounds = {
  horizontalMin: number;
  horizontalMax: number;
  verticalMin: number;
  verticalMax: number;
  crossUSeam?: true;
};

export const TORUS_U_SEAM_UNAVAILABLE = "Crossing the u seam requires a full-turn Torus u domain.";

export type TorusUSeamAvailability = "full-turn" | "trimmed" | null;

export function torusUSeamAvailability(definition: CanonicalSurfaceDefinition): TorusUSeamAvailability {
  if (definition.domain.kind !== "parameter" || !presetMarkerMatches(definition, "torus")) return null;
  const { u } = definition.domain;
  const turn = 2 * Math.PI;
  return u.periodic && Math.abs(u.max - u.min - turn) <= 16 * Number.EPSILON * turn ? "full-turn" : "trimmed";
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
