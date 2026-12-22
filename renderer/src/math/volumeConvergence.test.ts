import { expect, it } from "vitest";
import {
  sectionSurface,
  sectionVolume,
  type SectionVector,
} from "@math3d/core";
// Empirical regression limits for these two solids only. The slab error and
// tessellation error can cancel, so monotonic improvement is not required.
const directions: SectionVector[] = [
  [0, 0, 1],
  [1, 0, 0],
  [1, 1, 1],
];
for (const [source, reference] of [
  ["Sphere[3]", 36 * Math.PI],
  ["Torus[3,1]", 6 * Math.PI ** 2],
] as const) {
  for (const [grid, limit] of [
    [16, 0.055],
    [32, 0.014],
    [64, 0.004],
  ] as const) {
    it(
      "GUX54 compares " +
        source +
        " at grid " +
        grid +
        " over three directions and slab counts",
      () => {
        const mesh = sectionSurface(source, grid);
        for (const normal of directions) {
          let previous: number | null = null;
          for (const slabs of [16, 32, 64]) {
            const run = sectionVolume(mesh, normal, slabs);
            expect(run.rows).toHaveLength(slabs);
            expect(run.volume).toBeGreaterThan(0);
            expect(Math.abs(run.volume! - reference) / reference).toBeLessThan(
              limit,
            );
            if (previous !== null) expect(run.coarse).toBe(previous);
            previous = run.volume;
          }
        }
      },
      60000,
    );
  }
}
