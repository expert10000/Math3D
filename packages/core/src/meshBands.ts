import { levelDistribution } from "./meshAreaProfile";
import type { SliceMesh } from "./planeSlice";

export const bandsMethod = "harmonic-equal-area/1" as const;

export function meshBands(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  if (
    !Array.isArray(settings) ||
    settings.length !== 3 ||
    !Number.isSafeInteger(settings[2]) ||
    settings[2] < 2 ||
    settings[2] > 32
  )
    throw Error("Choose 2 to 32 equal-area bands");
  const count = settings[2];
  const { metadata, at, flat } = levelDistribution(input, settings.slice(0, 2), signal);
  const { min, max, total } = metadata;
  const targetArea = total / count;
  const bands: {
    id: number;
    lower: number;
    upper: number;
    area: number;
    error: number;
    iterations: number;
  }[] = [];
  let previous = 0,
    lower = min;
  for (let k = 1; k <= count; k++) {
    const goal = total * (k / count);
    let lo = min,
      hi = max,
      iterations = 0;
    if (k < count) {
      // Keep a bracket even at jumps in the area distribution. The jump
      // belongs to the lower band when its upper boundary equals the level.
      if (at(lo).area >= goal) hi = lo;
      else
        for (; iterations < 64; iterations++) {
          const mid = lo + (hi - lo) / 2;
          if (mid === lo || mid === hi) break;
          if (at(mid).area < goal) lo = mid;
          else hi = mid;
        }
    }
    const upperCandidate = at(hi),
      lowerCandidate = at(lo);
    const cut =
      k < count && Math.abs(lowerCandidate.area - goal) < Math.abs(upperCandidate.area - goal)
        ? lowerCandidate
        : upperCandidate;
    const area = cut.area - previous,
      error = area - targetArea;
    if (Math.abs(error) > 1e-8 * targetArea || !(area > 0)) {
      const jump = flat.find((t) => t.a >= lo && t.a <= hi);
      if (jump)
        throw Error(
          "A constant face at " +
            jump.a +
            " V prevents equal-area cut " +
            k +
            ". Choose another band count or pin pair.",
        );
      throw Error("Equal-area cut " + k + " exceeds numerical resolution");
    }
    bands.push({ id: k, lower, upper: cut.level, area, error, iterations });
    lower = cut.level;
    previous = cut.area;
  }
  const sum = bands.reduce((s, b) => s + b.area, 0);
  if (Math.abs(sum - total) > 1e-10 * total) throw Error("Band areas do not reconstruct the surface");
  return {
    method: bandsMethod,
    ...metadata,
    count,
    targetArea,
    bands,
    maxError: Math.max(...bands.map((b) => Math.abs(b.error))),
  };
}
