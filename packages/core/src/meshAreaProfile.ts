import { harmonicFaces } from "./meshContour";
import type { SliceMesh } from "./planeSlice";

export const areaProfileMethod = "harmonic-sublevel-area/1" as const;

export function levelDistribution(input: SliceMesh, pins: number[], signal?: AbortSignal) {
  const { mesh, faces, metadata } = harmonicFaces(input, pins, signal);
  const p = mesh.positions;
  const triangles = faces.map(({ vertices: [i, j, k], v }) => {
    const [a, b, c] = v.slice().sort((u, w) => u - w);
    const x = [0, 1, 2].map((t) => p[3 * j + t] - p[3 * i + t]),
      y = [0, 1, 2].map((t) => p[3 * k + t] - p[3 * i + t]);
    const area =
      Math.hypot(x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]) / 2;
    return { a, b, c, area };
  });
  const total = triangles.reduce((s, t) => s + t.area, 0);
  const min = Math.min(...triangles.map((t) => t.a)),
    max = Math.max(...triangles.map((t) => t.c));
  const flat = triangles.filter((t) => t.a === t.c);
  // For a < level < b the sublevel set is the small triangle at a.
  // Above b subtract the triangle at c. Repeated values use only the
  // nonsingular branch. A constant triangle is an atom in the distribution.
  function at(level: number) {
    signal?.throwIfAborted();
    let area = 0,
      atom = 0;
    for (const { a, b, c, area: w } of triangles) {
      if (level >= c) {
        area += w;
        if (a === c && level === a) atom += w;
      } else if (level > a) {
        const fraction =
          level < b
            ? ((level - a) / (b - a)) * ((level - a) / (c - a))
            : 1 - ((c - level) / (c - b)) * ((c - level) / (c - a));
        area += w * fraction;
      }
    }
    if (!Number.isFinite(area) || area < 0 || area > total) throw Error("Invalid sublevel area");
    return { level, area, above: total - area, fraction: area / total, atom };
  }
  return {
    metadata: {
      ...metadata,
      min,
      max,
      total,
      flatFaces: flat.length,
      flatArea: flat.reduce((s, t) => s + t.area, 0),
    },
    at,
    flat,
  };
}
export function meshAreaProfile(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  if (
    !Array.isArray(settings) ||
    settings.length !== 3 ||
    !Number.isSafeInteger(settings[2]) ||
    settings[2] < 2 ||
    settings[2] > 128
  )
    throw Error("Choose 2 to 128 profile intervals");
  const intervals = settings[2];
  const { metadata, at } = levelDistribution(input, settings.slice(0, 2), signal);
  const { min, max } = metadata;
  const samples = Array.from({ length: intervals + 1 }, (_, i) =>
    at(i === intervals ? max : min + (max - min) * (i / intervals)),
  );
  if (samples.some((p, i) => i && p.area < samples[i - 1].area)) throw Error("Sublevel area decreased");
  return { method: areaProfileMethod, ...metadata, intervals, samples };
}
