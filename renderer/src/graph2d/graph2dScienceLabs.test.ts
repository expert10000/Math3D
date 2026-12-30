import { describe, expect, it } from "vitest";
import {
  analyzeGraph2DOdeLab, analyzeGraph2DParameterSlice, analyzeGraph2DParameterSpace, applyGraph2DAuthoring,
  graph2DOdeLabFingerprint,
  compileComplexExpressionAstPreview, createEmptyGraph2DDocument,
  createGraphComplexLabDocument, createLorenzDynamicsLab, evaluateGraph2DExpression, graph2DComplexContourSourceStatus,
  integrateVectorField3DTrajectories, liftGraph2DDynamics, refreshGraph2DComplexContour, reviewGraph2DComplexContour,
  type Graph2DAuthoringAction, type Graph2DDocument,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";

const domain = (min: number, max: number) => ({ min, max, includeMin: true, includeMax: true });
const style = { color: "#2563eb", lineWidth: 2, lineStyle: "solid" as const, visible: true };
function authored(actions: Graph2DAuthoringAction[]): Graph2DDocument {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("scientific-labs"));
  for (const action of actions) adapter.commitScene(applyGraph2DAuthoring(adapter.document(), action), action.type);
  return adapter.document();
}

describe("Differential Equations Lab", () => {
  it("compares the two integrators on one analytical IVP and locates level crossings", () => {
    const document = authored([{ type: "create-time-ode", draft: {
      label: "Fast decay", expression: "-80*(x-cos(t))-sin(t)",
      domain: domain(0, 6), stateDomain: domain(-2, 2), seed: { t: 0, x: 1.25 }, style,
    } }]);
    const result = analyzeGraph2DOdeLab(document, {
      objectId: document.selection.objectId!, tolerance: .0001, level: .5, direction: "both",
    });
    expect(result.rk4.forward?.stop).toBe("time-boundary");
    expect(result.backwardEuler.forward?.stop).toBe("time-boundary");
    expect(result.rk4.forward?.last.x).toBeCloseTo(Math.cos(6), 4);
    expect(result.backwardEuler.forward?.last.x).toBeCloseTo(Math.cos(6), 3);
    expect(result.comparison?.maximumDifference).toBeGreaterThan(0);
    expect(result.decay).toMatchObject({ fastestTime: .0125, spanRatio: 480 });
    expect(result.events.events.map(event => event.direction)).toEqual(["falling", "rising"]);
    expect(result.events.events[0].t).toBeCloseTo(Math.PI / 3, 2);
    const limited = analyzeGraph2DOdeLab(document, {
      objectId: document.selection.objectId!, tolerance: .0001, level: .5, direction: "both", maxEvents: 1,
    });
    expect(limited.events).toMatchObject({ status: "incomplete", events: [expect.objectContaining({ direction: "falling" })] });
    expect(limited.fingerprint).not.toBe(result.fingerprint);
  });

  it("keeps solver and event work within their requested budget and binds it to the result", () => {
    const document = authored([{ type: "create-time-ode", draft: {
      label: "Slow decay", expression: "-x", domain: domain(0, 6), stateDomain: domain(0, 2), seed: { t: 0, x: 1 }, style,
    } }]);
    const request = { objectId: document.selection.objectId!, tolerance: .0001, level: .5, direction: "both" as const, maxEvaluations: 8 };
    const sparse = analyzeGraph2DOdeLab(document, request);
    expect(sparse.rk4.forward?.stop).toBe("sample-limit");
    for (const solver of [sparse.rk4, sparse.backwardEuler]) expect(solver.samplesEvaluated).toBeLessThanOrEqual(8);
    expect(sparse.events).toMatchObject({ status: "incomplete", events: [] });
    expect(sparse.events.evaluations).toBeLessThanOrEqual(8);
    expect(sparse.fingerprint).toBe(graph2DOdeLabFingerprint(document, request));
    expect(sparse.fingerprint).not.toBe(graph2DOdeLabFingerprint(document, { ...request, maxEvaluations: 512 }));
    expect(() => analyzeGraph2DOdeLab(document, { ...request, maxEvaluations: 12001 })).toThrow(/work budget/);
    expect(() => analyzeGraph2DOdeLab(document, { ...request, budgetScope: "total", maxEvaluations: 2 })).toThrow(/from 3/);
    for (const limit of [3, 512, 12000]) {
      const bounded = analyzeGraph2DOdeLab(document, { ...request, budgetScope: "total", maxEvaluations: limit });
      const { work } = bounded;
      expect(work).toMatchObject({ scope: "total", limit, rk4: bounded.rk4.samplesEvaluated,
        backwardEuler: bounded.backwardEuler.samplesEvaluated, events: bounded.events.evaluations });
      expect(work.total).toBe(work.rk4 + work.backwardEuler + work.events + work.decay);
      expect(work.total).toBeLessThanOrEqual(limit);
      if (limit === 512) expect(bounded.events.uncoveredIntervals.length).toBeGreaterThan(0);
      if (limit === 12000) {
        expect(bounded.events.status).toBe("complete");
        expect(bounded.events.events[0].t).toBeCloseTo(Math.log(2), 3);
      }
    }
  });

  it("lifts a parameterized planar field with its initial conditions and runs native 3D trajectories", () => {
    const document = authored([
      { type: "parameter-create", draft: { name: "a", min: -4, max: 4, step: .1, value: -2, unit: "" } },
      { type: "create-phase-portrait", draft: { label: "Oscillator",
        xDerivative: "y", yDerivative: "-a^2*x", domain: domain(-3, 3), yDomain: domain(-3, 3),
        seeds: [{ x: 1, y: 0 }], timeSpan: 7, fieldUnits: { x: "m", y: "m/s", time: "s" }, style } },
    ]);
    const field = liftGraph2DDynamics(document, document.selection.objectId!);
    expect(field.source.seeds[0].position).toEqual([1, 0, 0]);
    expect(field.source.field.kind).toBe("expressions");
    if (field.source.field.kind !== "expressions") throw new Error("Missing analytic field");
    const evaluated = evaluateGraph2DExpression(field.source.field.components[1].ast, { x: 2, y: 0, z: 0 });
    expect(evaluated).toMatchObject({ ok: true, value: -8 });
    expect(field.source.axes.map(axis => [axis.label, axis.unit])).toEqual([["x (m)", "1"], ["y (m/s)", "1"], ["z (m)", "1"]]);
    expect(field.workspace?.selectedLayer).toBe("trajectories");
    expect(integrateVectorField3DTrajectories(field).trajectories[0].points.length).toBeGreaterThan(2);
    const lorenz = createLorenzDynamicsLab();
    const result = integrateVectorField3DTrajectories(lorenz);
    expect(result.trajectories).toHaveLength(2);
    expect(result.trajectories.every(trajectory => trajectory.acceptedSteps > 30)).toBe(true);
  });

  it("represents time as a coordinate for a nonautonomous IVP", () => {
    const document = authored([{ type: "create-time-ode", draft: {
      label: "Driven", expression: "t-x", domain: domain(0, 4), stateDomain: domain(-5, 5),
      seed: { t: 1, x: 2 }, style,
    } }]);
    const field = liftGraph2DDynamics(document, document.selection.objectId!);
    expect(field.source.seeds[0].position).toEqual([2, 0, 1]);
    if (field.source.field.kind !== "expressions") throw new Error("Missing analytic field");
    const velocity = field.source.field.components.map(component =>
      evaluateGraph2DExpression(component.ast, { x: 2, y: 0, z: 3 }));
    expect(velocity.map(value => value.ok && value.value)).toEqual([1, 0, 1]);
  });

  it("uses the state domain for scalar ODE equilibrium branches and excludes time-dependent forcing", () => {
    const equation = (expression: string) => authored([
      { type: "parameter-create", draft: { name: "a", min: -2, max: 4, step: 0.1, value: 1, unit: "" } },
      { type: "create-time-ode", draft: { label: "Scalar dynamics", expression,
        domain: domain(0, 8), stateDomain: domain(-3, 3), seed: { t: 0, x: 1 }, style } },
    ]);
    const request = (document: Graph2DDocument) => ({ objectId: document.selection.objectId!, parameterName: "a", xMin: -5, xMax: 5 });
    const pitchfork = equation("a*x-x^3");
    const sweep = analyzeGraph2DParameterSpace(pitchfork, request(pitchfork));
    expect(sweep.interval).toEqual({ min: -3, max: 3 });
    expect(sweep.transitions).toMatchObject([{ kind: "multiple-root", from: 0, to: 0 }]);
    expect(sweep.slices.at(-1)?.roots.map(root => [root.x, root.stability])).toEqual([[-2, "stable"], [0, "unstable"], [2, "stable"]]);

    const numerical = equation("sin(x)-a");
    const slice = analyzeGraph2DParameterSlice(numerical, request(numerical), 0.5);
    expect(slice.method).toBe("numerical");
    expect(slice.roots[0]?.x).toBeCloseTo(Math.PI / 6);
    const driven = equation("a*x+sin(t)");
    expect(() => analyzeGraph2DParameterSpace(driven, request(driven))).toThrow("autonomous scalar ODE");
  });
});

describe("Complex Function Explorer", () => {
  it("uses the native complex evaluator and records a two-sheet branch model", () => {
    const target = createGraphComplexLabDocument({ expression: "sqrt(z)", branch: "sqrt" });
    expect(target.branchPolicy).toMatchObject({ profile: "sqrt", sheetCount: 2 });
    const fn = compileComplexExpressionAstPreview(target.function.normalizedAst, target.function.allowedVariables).fn!;
    expect(fn({ z: { re: 4, im: 0 } })).toEqual({ re: 2, im: 0 });
    const circular = createGraphComplexLabDocument({ expression: "1/z", branch: "none", unitCircle: true });
    expect(circular.contours[0]).toMatchObject({ kind: "circle", radius: 1, closed: true });
  });

  it("keeps a Graph contour linked when a native complex function is applied and refreshed", () => {
    const graph = authored([{ type: "create-parametric", draft: {
      label: "Unit circle", xExpression: "cos(t)", yExpression: "sin(t)", domain: domain(0, 2 * Math.PI), style,
    } }]);
    const contour = reviewGraph2DComplexContour(graph, graph.selection.objectId!).target;
    const target = createGraphComplexLabDocument({ expression: "1/z", branch: "none" }, contour);
    expect(target.contours).toEqual(contour.contours);
    expect(graph2DComplexContourSourceStatus(target, graph)).toBe("current");
    expect(refreshGraph2DComplexContour(target, graph).function.sourceText).toBe("1/z");
  });
});
