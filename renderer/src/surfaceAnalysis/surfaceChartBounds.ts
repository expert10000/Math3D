import type { SurfaceAxisDomain, SurfaceDomain } from "./contracts";

export type SurfaceChartDomain = Extract<SurfaceDomain, { kind: "graph" | "parameter" }>;

export type SurfaceChartBounds = {
  horizontalMin: number;
  horizontalMax: number;
  verticalMin: number;
  verticalMax: number;
};

export function surfaceChartAxes(domain: SurfaceChartDomain) {
  return domain.kind === "graph"
    ? { horizontal: { ...domain.x, label: "x" }, vertical: { ...domain.y, label: "y" } }
    : { horizontal: { ...domain.u, label: "u" }, vertical: { ...domain.v, label: "v" } };
}

export function surfaceChartBoundsErrors(domain: SurfaceChartDomain, bounds: SurfaceChartBounds) {
  const { horizontal, vertical } = surfaceChartAxes(domain);
  const rangeError = (value: number, axis: SurfaceAxisDomain) => {
    if (!Number.isFinite(value)) return "Enter a finite number.";
    if (value < axis.min || value > axis.max) return `Enter a value between ${axis.min} and ${axis.max}.`;
  };
  const orderError = (min: number, max: number) => min >= max ? "Maximum must be greater than minimum." : undefined;
  return {
    horizontalMin: rangeError(bounds.horizontalMin, horizontal),
    horizontalMax: rangeError(bounds.horizontalMax, horizontal) ?? orderError(bounds.horizontalMin, bounds.horizontalMax),
    verticalMin: rangeError(bounds.verticalMin, vertical),
    verticalMax: rangeError(bounds.verticalMax, vertical) ?? orderError(bounds.verticalMin, bounds.verticalMax),
  };
}

export function restrictSurfaceChartDomain(domain: SurfaceChartDomain, bounds: SurfaceChartBounds): SurfaceChartDomain {
  const problem = Object.values(surfaceChartBoundsErrors(domain, bounds)).find(Boolean);
  if (problem) throw new Error(problem);
  const trimAxis = (axis: SurfaceAxisDomain, min: number, max: number) =>
    min === axis.min && max === axis.max ? axis : { ...axis, min, max, periodic: false };
  return domain.kind === "graph"
    ? { kind: "graph", x: trimAxis(domain.x, bounds.horizontalMin, bounds.horizontalMax),
      y: trimAxis(domain.y, bounds.verticalMin, bounds.verticalMax) }
    : { kind: "parameter", u: trimAxis(domain.u, bounds.horizontalMin, bounds.horizontalMax),
      v: trimAxis(domain.v, bounds.verticalMin, bounds.verticalMax) };
}
