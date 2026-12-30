import type { FieldExplorerDifferenceSettings } from "@math3d/core";

type Scale = NonNullable<FieldExplorerDifferenceSettings["scale"]>;
type Palette = NonNullable<FieldExplorerDifferenceSettings["palette"]>;
const neutral = [241, 245, 249];
const endpoints = {
  "blue-red": [[47, 114, 219], [220, 65, 70]],
  "blue-orange": [[0, 83, 151], [153, 71, 0]],
  grayscale: [[22, 22, 22], [22, 22, 22]],
} satisfies Record<Palette, number[][]>;

/** Nearest-rank percentile of magnitudes. Only the color domain saturates. */
export function differenceColorDomain(values: readonly number[], signed: boolean, scale: Scale) {
  const magnitudes = values.map(Math.abs);
  const percentile = scale === "p95" ? .95 : scale === "p99" ? .99 : 1;
  const extent = scale === "full"
    ? magnitudes.reduce((max, value) => Math.max(max, value), 0)
    : magnitudes.sort((a, b) => a - b)[Math.ceil(percentile * magnitudes.length) - 1] ?? 0;
  let below = 0, above = 0;
  for (const value of values) {
    if (signed && value < -extent) below++;
    if (value > extent) above++;
  }
  return { low: signed && extent ? -extent : 0, high: extent, below, above };
}

export function differenceColor(value: number, extent: number, palette: Palette) {
  const intensity = extent ? Math.min(1, Math.abs(value) / extent) : Number(value !== 0);
  const target = endpoints[palette][value < 0 ? 0 : 1]!;
  const color = neutral.map((base, index) => Math.round(base + (target[index]! - base) * intensity));
  return "rgb(" + color.join(", ") + ")";
}

export function differencePattern(value: number, low: number, high: number, exceeds: boolean) {
  if (value < low || value > high) return "saturated";
  if (exceeds) return "exceeds";
  return value < 0 ? "negative" : value > 0 ? "positive" : undefined;
}
