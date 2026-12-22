import { slabTotal } from "./sectionVolume";
import { measurePlane, type SectionSurface } from "./planeStudy";
import { sectionProfile, type SectionProfile } from "./sectionVolume";
import type { SectionVector } from "./obliqueSection";
type Sample = SectionProfile["rows"][number];
export type RefinedSlab = Sample & {
  lower: number;
  upper: number;
  width: number;
  seed: number;
  depth: number;
};
export function seedSlabs(p: SectionProfile): RefinedSlab[] {
  return p.rows.map((row, i) => ({
    ...row,
    seed: i,
    depth: 0,
    width: p.width,
    lower: (i - p.slabs / 2) * p.width,
    upper: (i + 1 - p.slabs / 2) * p.width,
  }));
}
export function splitSlab(
  mesh: SectionSurface,
  normal: SectionVector,
  parent: RefinedSlab,
  signal?: AbortSignal,
): RefinedSlab[] {
  return [parent.lower, parent.distance].map((lower, i) => {
    const upper = i === 0 ? parent.distance : parent.upper;
    const width = upper - lower,
      distance = (upper + lower) / 2;
    const c = measurePlane(mesh, normal, distance, signal);
    return {
      lower,
      upper,
      width,
      distance,
      seed: parent.seed,
      depth: parent.depth + 1,
      status: c.status,
      paths: c.contours.length,
      holes: c.contours.filter((p) => p.depth !== null && p.depth % 2).length,
      area: c.area,
      perimeter: c.length,
      contribution: c.area === null ? null : width * c.area,
    };
  });
}
export type RefinementReason = "topology" | "unresolved" | "area";
export function refinementPairs(rows: RefinedSlab[], threshold: number) {
  const peak = rows.reduce((m, p) => Math.max(m, p.area ?? 0), 0);
  const pairs: {
    left: number;
    right: number;
    reason: RefinementReason;
    change: number;
  }[] = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i];
    const change =
      peak && a.area !== null && b.area !== null
        ? Math.abs(b.area - a.area) / peak
        : 0;
    const reason =
      a.area === null || b.area === null
        ? "unresolved"
        : a.paths !== b.paths || a.holes !== b.holes || a.status !== b.status
          ? "topology"
          : change >= threshold
            ? "area"
            : null;
    if (reason) pairs.push({ left: i - 1, right: i, reason, change });
  }
  return pairs;
}
// A topological difference only brackets a possible event. Never infer its exact position.
function candidate(rows: RefinedSlab[], threshold: number) {
  let best = 0,
    choice: { index: number; reason: RefinementReason } | undefined;
  for (const pair of refinementPairs(rows, threshold)) {
    for (const index of [pair.left, pair.right]) {
      const p = rows[index];
      if (p.depth >= 6) continue;
      const weight =
        pair.reason === "area"
          ? pair.change
          : pair.reason === "unresolved" && p.area === null
            ? 3
            : 2;
      const score = p.width * weight;
      if (score > best) {
        best = score;
        choice = { index, reason: pair.reason };
      }
    }
  }
  return choice;
}
export function adaptiveVolume(
  mesh: SectionSurface,
  normal: SectionVector,
  slabs: number,
  budget: number,
  threshold: number,
  signal?: AbortSignal,
) {
  if (
    ![8, 16, 32, 64].includes(slabs) ||
    !Number.isInteger(budget) ||
    budget < slabs ||
    budget > 128 ||
    mesh.indices.length * budget > 3200000 ||
    !Number.isFinite(threshold) ||
    threshold < 0.01 ||
    threshold > 1
  )
    throw Error(
      "Use 8, 16, 32 or 64 initial slabs, a budget from the slab count to 128, and a threshold from 0.01 to 1",
    );
  const initial = sectionProfile(mesh, normal, slabs, signal);
  const rows = seedSlabs(initial);
  const splits: {
    distance: number;
    reason: RefinementReason;
    depth: number;
  }[] = [];
  let evaluations = slabs;
  let stop: "threshold" | "depth" | "budget";
  while (true) {
    signal?.throwIfAborted();
    const next = candidate(rows, threshold);
    if (!next) {
      stop = refinementPairs(rows, threshold).length ? "depth" : "threshold";
      break;
    }
    if (evaluations + 2 > budget) {
      stop = "budget";
      break;
    }
    const p = rows[next.index];
    rows.splice(next.index, 1, ...splitSlab(mesh, normal, p, signal));
    evaluations += 2;
    splits.push({ distance: p.distance, reason: next.reason, depth: p.depth });
  }
  const coarse = slabTotal(initial.rows),
    volume = slabTotal(rows);
  const { source, grid, extent, direction, reference } = initial;
  return {
    source,
    grid,
    extent,
    direction,
    reference,
    normal: initial.normal,
    slabs: rows.length,
    initial,
    threshold,
    budget,
    evaluations,
    stop,
    splits,
    rows,
    pending: refinementPairs(rows, threshold),
    volume,
    coarse,
    difference:
      coarse === null || volume === null ? null : Math.abs(volume - coarse),
    absoluteError: volume === null ? null : Math.abs(volume - reference),
  };
}
export type AdaptiveVolume = ReturnType<typeof adaptiveVolume>;
