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
import { archiveTraces, proposeTrace, reopenTraces, traceInputs } from "@math3d/core";
it("GC22 opens snapshots and mapped history atomically and excludes unrelated parameters", () => {
  const make = (a: number, c: number) => {
    const base = createGraph2DDocument({
      stableKey: "r",
      source: {
        objects: [],
        variables: [
          { name: "a", value: a },
          { name: "b", value: 2 * a, expression: "2*a" },
          { name: "c", value: c },
        ],
        assumptions: [],
      },
    });
    return createGraph2DDocument({
      stableKey: "r",
      ...applyGraph2DAuthoring(base, {
        type: "create-parametric",
        draft: {
          label: "Point",
          xExpression: "b*cos(t)",
          yExpression: "b*sin(t)",
          domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
          style: { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" },
        },
      }),
    });
  };
  const d = make(1, 2),
    id = d.source.objects[0].id;
  const a = proposeTrace(d, id, "capture");
  expect(a.inputs.dependencies.map((v) => v.name)).toEqual(["a", "b"]);
  expect(traceInputs(make(1, 3), id)).toEqual(a.inputs);
  const b = proposeTrace(make(2, 2), id, "refresh", a),
    freeze = proposeTrace(d, id, "freeze", a);
  expect(b.trace.distance).toBeCloseTo(2 * a.trace.distance);
  expect(freeze.trace.distance).toBe(a.trace.distance);
  expect(() => proposeTrace(d, id, "refresh", freeze)).toThrow();
  const fork = proposeTrace(d, id, "fork", b),
    text = archiveTraces([a, b, fork]);
  expect(reopenTraces(text, new Map([[a.id, "other"]]))[1].id).toBe("other");
  expect(() => reopenTraces(text, new Map([[a.id, fork.id]]))).toThrow();
  expect(() => reopenTraces(text.replace('"steps":512', '"steps":32'))).toThrow();
  expect(reopenTraces(archiveTraces([freeze]))[0]).toEqual(freeze);
});
