import type { SurfaceConvergencePayload } from "./contracts";

type RegionAxis = { label: "u" | "v" | "x" | "y"; min: number; max: number };
type SurfaceConvergenceRegion = {
  horizontal: RegionAxis;
  vertical: RegionAxis;
  footprint: NonNullable<SurfaceConvergencePayload["footprint"]>;
};

export const SURFACE_REGION_PIXELS = 128;

export function recordedSurfaceConvergenceRegion(
  { scope, method, domain, footprint }: Pick<SurfaceConvergencePayload, "scope" | "method" | "domain" | "footprint">,
): SurfaceConvergenceRegion | null {
  if (scope !== "selection" || method !== "chart-midpoint" || !footprint ||
      footprint.parameterCoordinates.length !== 2 * footprint.selected.length) return null;

  const axes: Pick<SurfaceConvergenceRegion, "horizontal" | "vertical"> | null = domain.kind === "parameter"
    ? { horizontal: { ...domain.u, label: "u" }, vertical: { ...domain.v, label: "v" } }
    : domain.kind === "graph"
      ? { horizontal: { ...domain.x, label: "x" }, vertical: { ...domain.y, label: "y" } }
      : null;
  if (!axes) return null;
  for (const { min, max } of [axes.horizontal, axes.vertical]) {
    if (!Number.isFinite(max - min) || max <= min) return null;
  }
  return { ...axes, footprint };
}

/** Project original sample positions, with increasing vertical coordinates pointing up. */
export function rasterizeSurfaceConvergenceRegion({ horizontal, vertical, footprint }: SurfaceConvergenceRegion) {
  const size = SURFACE_REGION_PIXELS;
  const pixels = new Uint8Array(size * size);
  const { parameterCoordinates, selected } = footprint;
  const width = horizontal.max - horizontal.min;
  const height = vertical.max - vertical.min;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < selected.length; i++) {
    if (!selected[i]) continue;
    const x = parameterCoordinates[2 * i];
    const y = parameterCoordinates[2 * i + 1];
    if (!(x >= horizontal.min && x <= horizontal.max && y >= vertical.min && y <= vertical.max)) continue;
    const column = Math.min(size - 1, Math.floor((x - horizontal.min) / width * size));
    const row = size - 1 - Math.min(size - 1, Math.floor((y - vertical.min) / height * size));
    pixels[row * size + column] = 1;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { pixels, extent: minX === Infinity ? null : { minX, maxX, minY, maxY } };
}
