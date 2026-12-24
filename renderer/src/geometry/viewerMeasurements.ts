import { computeGeometryAnalysisBasicMetrics, type GeometryAnalysisBasicMetrics } from "./analysisBridge";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
export const measureBody = (mesh: SurfaceMeshData) =>
  computeGeometryAnalysisBasicMetrics(mesh, { verifyBoundary: true });
export const displayValue = (v: number) => String(Number(v.toPrecision(6)));
export function dimensions({ bounds }: Pick<GeometryAnalysisBasicMetrics, "bounds">) {
  if (!bounds) return { lines: [], labels: [] };
  const { min, max } = bounds,
    span = max.map((v, i) => v - min[i]),
    gap = Math.max(...span) * 0.12;
  const start = min.map((v) => v - gap);
  const point = (k: number, v: number) => ({
    x: k === 0 ? v : start[0],
    y: k === 1 ? v : start[1],
    z: k === 2 ? v : start[2],
  });
  const lines = span.flatMap((v, i) => (v > 0 ? [[point(i, min[i]), point(i, max[i])]] : []));
  const labels = span.flatMap((v, i) =>
    v > 0
      ? [
          {
            position: point(i, (min[i] + max[i]) / 2),
            text: "XYZ"[i] + " " + displayValue(v) + " u",
            color: 0x075678,
          },
        ]
      : [],
  );
  return { lines, labels };
}
export function readPins(): string[] {
  try {
    const x = JSON.parse(localStorage.getItem("math3d.geometry.measurePins") || "[]");
    return Array.isArray(x) ? x.filter((id) => typeof id === "string").slice(0, 16) : [];
  } catch {
    return [];
  }
}
