import { describe, expect, it } from "vitest";
import {
  analyzeGraph2DParameterPlane, analyzeGraph2DParameterPlaneSlice, analyzeGraph2DParameterSlice, analyzeGraph2DParameterSpace, applyGraph2DAuthoring,
  createEmptyGraph2DDocument, graph2DParameterSpaceFingerprint, previewGraph2DParameterValues,
  type Graph2DAuthoringAction, type Graph2DParameterSpaceRequest,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";

function family(expression: string, controls = { min: -2, max: 4, step: 0.1, value: 1 }, dependent = false, twoParameters = false) {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("parameter-space"));
  const apply = (action: Graph2DAuthoringAction) => adapter.commitScene(applyGraph2DAuthoring(adapter.document(), action), action.type);
  apply({ type: "parameter-create", draft: { name: "a", ...controls, unit: "" } });
  if (dependent) adapter.commitMathInput("b = 2*a");
  if (twoParameters) apply({ type: "parameter-create", draft: { name: "b", min: -3, max: 3, step: .1, value: 0, unit: "" } });
  apply({ type: "create", draft: {
    label: "Family", expression,
    domain: { min: -3, max: 3, includeMin: true, includeMax: true },
    style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
  } });
  const request: Graph2DParameterSpaceRequest = {
    objectId: adapter.document().selection.objectId!, parameterName: "a", xMin: -3, xMax: 3,
  };
  return { adapter, document: adapter.document(), request, apply };
}

describe("Parameter Space Explorer", () => {
  it("classifies both cubic regions, double-root branches and the triple-root cusp", () => {
    const { document, request } = family("x^3-a*x+b", undefined, false, true);
    const plane = { ...request, secondParameterName: "b" };
    expect(analyzeGraph2DParameterPlane(document, plane)).toMatchObject({ kind: "cusp", coefficientAxis: "a", sign: 1 });
    expect(analyzeGraph2DParameterPlane(document, { ...plane, parameterName: "b", secondParameterName: "a" }))
      .toMatchObject({ kind: "cusp", coefficientAxis: "b" });
    const multiplicities = (a: number, b: number) => analyzeGraph2DParameterPlaneSlice(document, plane, a, b).roots.map(root => root.multiplicity);
    expect(multiplicities(3, 0)).toEqual([1, 1, 1]);
    expect(multiplicities(3, 2.1)).toEqual([1]);
    expect(multiplicities(3, 2)).toEqual([1, 2]);
    expect(multiplicities(3, -2)).toEqual([2, 1]);
    expect(multiplicities(0, 0)).toEqual([3]);
    expect(analyzeGraph2DParameterPlane(document, { ...plane, xMin: -.5, xMax: .5 }).kind).toBe("sampled");
  });

  it("traces actual quadratic mergers and excludes interval exits from the merger contour", () => {
    const { document, request } = family("(x-b)^2-a", undefined, false, true);
    const plane = analyzeGraph2DParameterPlane(document, { ...request, secondParameterName: "b", xMin: -.5, xMax: .5 });
    expect(plane.kind).toBe("sampled");
    if (plane.kind !== "sampled") return;
    expect([...new Set(plane.counts)].sort()).toEqual([0, 1, 2]);
    expect(plane.mergers.length).toBeGreaterThan(0);
    plane.mergers.flat().forEach(point => {
      expect(point.a).toBeCloseTo(0, 10);
      expect(Math.abs(point.b)).toBeLessThan(.5);
    });
  });

  it("separates the merger from both x-limit crossings and recomputes when the interval changes", () => {
    const { document, request } = family("(x-0.25)^2-a-b", undefined, false, true);
    const query = { ...request, secondParameterName: "b", xMin: 0, xMax: 1 };
    const plane = analyzeGraph2DParameterPlane(document, query);
    if (plane.kind !== "sampled") throw new Error("Expected a sampled plane.");
    expect(plane.windowContoursLimited).toBe(false);
    expect(plane.mergers.length).toBeGreaterThan(0);
    for (const point of plane.mergers.flat()) expect(point.a + point.b).toBeCloseTo(0, 9);
    expect(plane.windowContours.map(({ limit, x }) => [limit, x])).toEqual([["lower", 0], ["upper", 1]]);
    for (const contour of plane.windowContours) {
      expect(contour.included).toBe(true);
      expect(contour.segments.length).toBeGreaterThan(0);
      for (const point of contour.segments.flat()) expect(point.a + point.b).toBeCloseTo((contour.x - .25) ** 2, 9);
    }
    expect([-.1, .05, .2, .7].map(a => analyzeGraph2DParameterPlaneSlice(document, query, a, 0).roots.length))
      .toEqual([0, 2, 1, 0]);

    const narrowed = analyzeGraph2DParameterPlane(document, { ...query, xMin: .625 });
    if (narrowed.kind !== "sampled") throw new Error("Expected a sampled plane.");
    expect(narrowed.mergers).toHaveLength(0);
    expect(narrowed.windowContours.map(({ limit, x }) => [limit, x])).toEqual([["lower", .625], ["upper", 1]]);
    for (const point of narrowed.windowContours[0].segments.flat()) expect(point.a + point.b).toBeCloseTo(.140625, 9);
  });

  it("omits a repeated root on the x limit and a tangential contact in parameter space", () => {
    for (const expression of ["x^2-a-b", "x-(a+b)^2"]) {
      const { document, request } = family(expression, undefined, false, true);
      const plane = analyzeGraph2DParameterPlane(document, { ...request, secondParameterName: "b", xMin: 0, xMax: 1 });
      if (plane.kind !== "sampled") throw new Error("Expected a sampled plane.");
      expect(plane.windowContours.map(contour => contour.limit)).toEqual(["upper"]);
    }
  });

  it("moves two controls in one undoable command without invalidating the sweep", () => {
    const { adapter, document, request, apply } = family("x^3-a*x+b", undefined, false, true);
    const plane = { ...request, secondParameterName: "b" };
    const updated = apply({ type: "parameter-value", values: { a: 2, b: 1 } });
    expect(updated.source.variables.map(variable => variable.value)).toEqual([2, 1]);
    expect(graph2DParameterSpaceFingerprint(updated, plane)).toEqual(graph2DParameterSpaceFingerprint(document, plane));
    expect(adapter.undo()!.source.variables.map(variable => variable.value)).toEqual([1, 0]);
  });
  it("finds the cubic pitchfork, its triple root and changes in stability", () => {
    const { document, request } = family("x^3-a*x");
    const result = analyzeGraph2DParameterSpace(document, request);
    expect(result.slices).toHaveLength(61);
    expect(result.slices[0].roots[0]).toMatchObject({ x: 0, multiplicity: 1, stability: "unstable" });
    const origin = result.slices.find(slice => slice.parameter === 0)!;
    expect(origin.roots).toEqual([{ x: 0, residual: 0, slope: 0, sensitivity: null, multiplicity: 3, possibleMultiple: true, stability: "zero-slope" }]);
    const right = result.slices.at(-1)!;
    expect(right.roots.map(root => root.x)).toEqual([-2, 0, 2]);
    expect(right.roots.map(root => root.stability)).toEqual(["unstable", "stable", "unstable"]);
    expect(right.roots[0].sensitivity).toBeCloseTo(-.25);
    expect(right.roots[2].sensitivity).toBeCloseTo(.25);
    expect(result.transitions).toMatchObject([{ kind: "multiple-root", from: 0, to: 0, before: 1, after: 3, root: { multiplicity: 3 } }]);
    expect(result.branches).toHaveLength(3);
    expect(result.branches.every(branch => branch.points.some(point => point.parameter === 0 && point.root.x === 0))).toBe(true);
  });

  it("locates the double root of an off-grid fold and joins the two branches there", () => {
    const { document, request } = family("x^2-a+0.035", { min: -.1, max: .1, step: .1, value: 0 });
    const result = analyzeGraph2DParameterSpace(document, request);
    const transition = result.transitions.find(event => event.kind === "fold")!;
    expect(transition).toMatchObject({ kind: "fold", before: 0, after: 2,
      root: { x: 0, multiplicity: 2, stability: "zero-slope", sensitivity: null } });
    expect(transition.from).toBeLessThan(.035);
    expect(transition.to).toBeGreaterThan(.035);
    expect(transition.to - transition.from).toBeLessThan(.0003);
    expect(transition.parameter).toBeCloseTo(.035, 8);
    expect(transition.root.residual).toBeLessThan(1e-10);
    expect(result.slices.some(slice => slice.parameter === transition.parameter)).toBe(false);
    expect(result.branches).toHaveLength(2);
    expect(result.branches.every(branch => branch.points[0]?.parameter === transition.parameter)).toBe(true);
    expect(analyzeGraph2DParameterSlice(document, request, .034).roots).toHaveLength(0);
    expect(analyzeGraph2DParameterSlice(document, request, .036).roots).toHaveLength(2);
  });

  it("locates a disappearing pair when the narrowed bracket lands exactly on the fold", () => {
    const { document, request } = family("(x-0.25)^2+a-0.03125", { min: -.125, max: .125, step: .125, value: 0 });
    const transition = analyzeGraph2DParameterSpace(document, request).transitions.find(event => event.kind === "fold");
    expect(transition).toMatchObject({ parameter: .03125, before: 2, after: 0, root: { x: .25, multiplicity: 2 } });
  });

  it("retains a root-count bracket for interval exits and a degenerate sweep direction", () => {
    const exiting = family("x^2-(0.5+a)^2", { min: 0, max: .1, step: .1, value: 0 });
    const transitions = analyzeGraph2DParameterSpace(exiting.document, { ...exiting.request, xMin: -.52, xMax: .52 }).transitions;
    expect(transitions).toMatchObject([{ kind: "root-count-change", before: 2, after: 0 }]);
    expect(transitions[0]!.from).toBeLessThanOrEqual(.02);
    expect(transitions[0]!.to).toBeGreaterThanOrEqual(.02);

    const degenerate = family("x^2-(a-0.035)^3", { min: -.1, max: .1, step: .1, value: 0 });
    expect(analyzeGraph2DParameterSpace(degenerate.document, degenerate.request).transitions)
      .toMatchObject([{ kind: "root-count-change", before: 0, after: 2 }]);
  });

  it("tracks total sensitivity through derived parameters and keeps the family fingerprint stable while scrubbing", () => {
    const { document, request } = family("x-b", undefined, true);
    const slice = analyzeGraph2DParameterSlice(document, request, .5);
    expect(slice.roots[0].x).toBeCloseTo(1);
    expect(slice.roots[0].sensitivity).toBeCloseTo(2);
    const preview = previewGraph2DParameterValues(document, { a: .5 });
    expect(graph2DParameterSpaceFingerprint(preview, request)).toBe(graph2DParameterSpaceFingerprint(document, request));
    expect(graph2DParameterSpaceFingerprint(preview, { ...request, xMax: 2 })).not.toBe(graph2DParameterSpaceFingerprint(document, request));
  });

  it("does not mistake a pole for a root or a zero function for a discrete branch", () => {
    const pole = family("1/(x-a)");
    expect(analyzeGraph2DParameterSlice(pole.document, pole.request, .1).roots).toHaveLength(0);
    const continuum = family("a*x");
    expect(analyzeGraph2DParameterSlice(continuum.document, continuum.request, 0)).toMatchObject({ status: "all-x", roots: [] });
  });

  it("commits parameter and selected root atomically and restores them together on Undo", () => {
    const { adapter, request, apply } = family("x^2-a+0.035", { min: -.1, max: .1, step: .1, value: .1 });
    const initial = apply({ type: "parameter-value", name: "a", value: .1,
      anchor: { objectId: request.objectId, x: Math.sqrt(.065) } });
    const fold = analyzeGraph2DParameterSpace(initial, request).transitions.find(event => event.kind === "fold")!;
    const updated = apply({ type: "parameter-value", name: "a", value: fold.parameter, anchor: { objectId: request.objectId, x: fold.root.x } });
    expect(updated.source.variables[0].value).toBeCloseTo(.035, 8);
    expect(updated.selection.probe).toEqual({ objectId: request.objectId, x: 0, y: 0 });
    const undone = adapter.undo()!;
    expect(undone.source.variables[0].value).toBe(.1);
    expect(undone.selection.probe).toEqual(initial.selection.probe);
  });
});
