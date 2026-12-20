import { it, expect } from "vitest";
import {
  createGraph2DDocument,
  applyGraph2DAuthoring,
  createEmptyGraph2DDocument,
  inspectGraphVisit,
} from "@math3d/core";
import { traceCurve, parabolaEnvelope } from "../../../packages/core/src/curveTrace";
const scene = (yExpression: string) =>
  createGraph2DDocument({
    stableKey: "trace",
    ...applyGraph2DAuthoring(createEmptyGraph2DDocument("trace"), {
      type: "create-parametric",
      draft: {
        label: "Point",
        xExpression: "t-sin(t)",
        yExpression,
        domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
        style: { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" },
      },
    }),
  });
it("GC21 traces a cycloid arch with a stationary start and convergence estimate", () => {
  const d = scene("1-cos(t)"),
    objectId = d.source.objects[0].id;
  const fine = traceCurve(d, objectId);
  expect(fine.distance).toBeCloseTo(8, 4);
  expect(fine.refinementDelta).toBeLessThan(traceCurve(d, objectId, 256).refinementDelta);
  expect(inspectGraphVisit(d, { objectId, coordinate: 0 }).visit?.speed).toBeCloseTo(0);
  expect(traceCurve(d, objectId, 32, true).paths[0][0].t).toBeCloseTo(2 * Math.PI);
  const g = scene("1/(t-pi)");
  expect(traceCurve(g, g.source.objects[0].id).paths).toHaveLength(2);
});
it("GC21 checks both ends of a bounded line envelope", () => {
  for (const x of [-1, 0, 1])
    expect(parabolaEnvelope(x, -1, 1)).toMatchObject({
      t: x,
      reachable: true,
      y: x * x,
      residual: 0,
      derivative: 0,
    });
  for (const x of [-1.01, 1.01]) expect(parabolaEnvelope(x, -1, 1).reachable).toBe(false);
});
