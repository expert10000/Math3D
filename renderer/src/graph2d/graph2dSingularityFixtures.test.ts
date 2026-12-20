import { expect, it } from "vitest";
import { evaluateGraph2DParametric } from "@math3d/core";
import { singularityCurve, singularityFixtures } from "./parametricSingularityFixtures";

it.each(singularityFixtures)("$id authors the analytical reference without changing existing contracts", fixture => {
  const curve = singularityCurve(fixture.x, fixture.y, fixture.bounds[0], fixture.bounds[1]);
  expect(curve.kind).toBe("parametric");
  for (const parameter of fixture.parameters) expect(evaluateGraph2DParametric(curve, {}, parameter)).not.toBeNull();
  if (["F01", "F02", "F03", "F04", "F05", "F16", "F17", "F21"].includes(fixture.id)) {
    for (const parameter of fixture.parameters) {
      const p = evaluateGraph2DParametric(curve, {}, parameter)!;
      expect(Math.hypot(p.x, p.y)).toBeLessThan(1e-12);
    }
  }
});
