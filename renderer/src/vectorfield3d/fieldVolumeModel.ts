import type { FieldVolumeStop, Graph2DScientificVolume } from "@math3d/core";

export function volumePalette(stops: readonly FieldVolumeStop[]): Uint8Array {
  if (stops.length < 2 || stops.length > 8 || stops[0]!.position !== 0 ||
      stops.at(-1)!.position !== 1 || stops.some((stop, i) =>
        !Number.isFinite(stop.position) || i > 0 && stop.position <= stops[i - 1]!.position ||
        !/^#[0-9a-f]{6}$/i.test(stop.color) || !(stop.opacity >= 0 && stop.opacity <= 1)))
    throw new RangeError("Use 2–8 ordered transfer stops, including 0 and 1, with opacity from 0 to 1.");
  const rgba = stops.map(({ color, opacity }) =>
    [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).concat(opacity * 255));
  const data = new Uint8Array(256 * 4);
  for (let i = 0, upper = 1; i < 256; i++) {
    const position = i / 255;
    while (position > stops[upper]!.position) upper++;
    const a = stops[upper - 1]!, b = stops[upper]!;
    const weight = (position - a.position) / (b.position - a.position);
    for (let channel = 0; channel < 4; channel++)
      data[4 * i + channel] = Math.round(rgba[upper - 1]![channel]! * (1 - weight) +
        rgba[upper]![channel]! * weight);
  }
  return data;
}

/** Reorder the verified X-major scalar values for a WebGL X-fastest texture. */
export type RayVolumeInput = Pick<Graph2DScientificVolume, "sampleShape"> & {
  values: readonly number[] | Float64Array;
};

export function packRayVolume(volume: RayVolumeInput) {
  const [nx, ny, nz] = volume.sampleShape;
  if ([nx, ny, nz].some(n => !Number.isInteger(n) || n < 2 || n > 64) ||
      volume.values.length !== nx * ny * nz) throw new RangeError("Unsupported bounded volume shape.");
  let low = Infinity, high = -Infinity;
  for (const value of volume.values) {
    if (!Number.isFinite(value)) throw new RangeError("Ray volume requires finite verified samples.");
    low = Math.min(low, value); high = Math.max(high, value);
  }
  const span = high - low;
  if (!Number.isFinite(span)) throw new RangeError("Volume range exceeds GPU normalization limits.");
  const bytes = new Uint8Array(nx * ny * nz);
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++)
    bytes[(z * ny + y) * nx + x] = span
      ? Math.round((volume.values[(x * ny + y) * nz + z]! - low) / span * 255) : 0;
  return { bytes, low, high, quantization: span / 255 };
}
