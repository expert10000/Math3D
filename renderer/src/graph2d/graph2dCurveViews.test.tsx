import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createGraph2DDocument, parseGraph2DExpression, type Graph2DGraphObject,
  type Graph2DSamplePoint, type Graph2DSampledSeries, type Graph2DSampleSegment } from "@math3d/core";
import { createScalarColorScale } from "../math/colorMaps";
import { graphCurveColor, graphCurveMetricEvaluator } from "./graph2dCurveMetrics";
import { prepareGraph2DLinkedViews, linkedTableRows } from "./graph2dLinkedViewModel";
import { Graph2DPlot } from "./Graph2DPlot";
import { Graph2DLinkedViews } from "./Graph2DLinkedViews";

const domain = { min: -4, max: 4, includeMin: true, includeMax: true };
const segment = (...points: Graph2DSamplePoint[]): Graph2DSampleSegment => ({ points, openStart: false, openEnd: false });
function expression(source: string, variables: readonly string[] = ["x"]) {
  const parsed = parseGraph2DExpression(source, variables);
  if (!parsed.ok) throw new Error(`Invalid test expression ${source}`);
  return parsed.ast;
}
const explicit = (id: string, formula: string, variables?: readonly string[]) => ({
  id, kind: "explicit-cartesian" as const, label: id, domain,
  expression: { source: formula, variable: "x" as const, ast: expression(formula, variables) },
});
const graph = (objects: Graph2DGraphObject[], variables: { name: string; value: number }[] = []) =>
  createGraph2DDocument({ stableKey: "curve-views", source: { objects, variables, assumptions: [] } });
function sampled(document: ReturnType<typeof graph>, index: number, ...segments: Graph2DSampleSegment[]): Graph2DSampledSeries {
  const style = document.display.objects[index];
  return { objectId: style.objectId, style, artifact: { segments, samplerVersion: 1, samplesEvaluated: 0, diagnostics: [], converged: true } };
}

describe("curve color mapping and linked views", () => {
  it("uses mathematical signed curvature and a symmetric zero-centered color scale", () => {
    const source = explicit("f", "sin(x)");
    const evaluate = graphCurveMetricEvaluator(source, {});
    expect(evaluate.values(0)?.curvature).toBeCloseTo(0);
    expect(evaluate.values(Math.PI / 2)?.curvature).toBeCloseTo(-1);
    expect(evaluate.values(-Math.PI / 2)?.curvature).toBeCloseTo(1);
    const scale = createScalarColorScale([-1, 0, 0.3, null, NaN], true)!;
    expect(scale.range).toEqual({ min: -1, max: 1 });
    expect(new Set([-1, 0, 1, null].map(scale.color)).size).toBe(4);
    expect(createScalarColorScale([null, NaN, Infinity], false)).toBeNull();
  });

  it("evaluates approximation, residual, sampled distance, sensitivity and chord error with distinct quantities", () => {
    const source = explicit("f", "a*x^2", ["x", "a"]);
    const comparison = explicit("g", "x");
    const root: Graph2DGraphObject = { id: "level", kind: "implicit", domain, yDomain: domain, label: "F",
      expression: { source: "y-x^2", variable: "xy", ast: expression("y-x^2", ["x", "y"]) } };
    const document = graph([source, comparison, root], [{ name: "a", value: 2 }]);
    const path = sampled(document, 0, segment({ x: 0, y: 0 }, { x: 2, y: 8 }));
    const reference = sampled(document, 1, segment({ x: -4, y: -4 }, { x: 4, y: 4 }));
    const value = (metric: Parameters<typeof graphCurveColor>[2]["metric"], referenceId?: string) =>
      graphCurveColor(document, path, { metric, referenceId, parameter: "a" }, [path, reference])?.runs[0]?.value;
    expect(value("approximation", "g")).toBeCloseTo(1);
    expect(value("residual", "level")).toBeCloseTo(3);
    expect(value("distance", "g")).toBeCloseTo(1 / Math.sqrt(2));
    expect(value("sensitivity")).toBeCloseTo(1);
    expect(value("numericalError")).toBeCloseTo(2);
    expect(value("approximation")).toBeNull();
  });

  it("retains rendering gaps, object IDs and line dash continuity", () => {
    const source = explicit("f", "x^3");
    const document = graph([source]);
    const item = sampled(document, 0, segment({ x: -2, y: -8 }, { x: -1, y: -1 }, { x: -.5, y: -.125 }),
      segment({ x: 1, y: 1 }, { x: 2, y: 8 }));
    const mapping = graphCurveColor(document, item, { metric: "curvature" }, [item])!;
    expect(mapping.runs.map(run => run.startsSegment)).toEqual([true, false, true]);
    expect(mapping.runs.map(run => Math.sign(run.value!))).toEqual([-1, -1, 1]);
    const svg = renderToStaticMarkup(<Graph2DPlot display={document.display} size={{ width: 640, height: 480 }}
      series={[{ ...item, style: { ...item.style, lineStyle: "dashed" } }]} curveColors={new Map([["f", mapping]])} />);
    expect(svg).toContain('data-graph2d-color-map="curvature"');
    expect(svg).toContain('data-graph2d-path="f"');
    expect(svg).toContain('stroke-dashoffset="-');
  });

  it("uses one native probe coordinate across the table and all three profiles", () => {
    const source = explicit("f", "a*sin(x)", ["x", "a"]);
    const segments = [segment({ x: -3, y: 0 }, { x: -1, y: 0 }), segment({ x: 0, y: 0 }, { x: 3, y: 0 })];
    const model = prepareGraph2DLinkedViews(source, { a: 1 })(segments, { min: -2, max: 2 });
    const selected = model.probeAt(1)!;
    expect(selected).toEqual({ objectId: "f", x: 1, y: Math.sin(1) });
    expect(model.probeAt(-.5)).toBeNull();
    expect(model.at(1)?.slope).toBeCloseTo(Math.cos(1));
    const updated = prepareGraph2DLinkedViews(source, { a: 2 })(segments, { min: -2, max: 2 });
    expect(updated.at(selected.x)?.y).toBeCloseTo(2 * Math.sin(1));
    const panel = renderToStaticMarkup(<Graph2DLinkedViews source={source} model={updated} probe={selected} onSelect={() => {}} />);
    expect((panel.match(/data-testid="graph2d-linked-marker"/g) ?? [])).toHaveLength(3);
    expect(panel).toContain('aria-pressed="true"');
  });

  it("keeps exact boundaries on a log axis and includes one exact selected row without filling a sampling gap", () => {
    const source = explicit("f", "x^2");
    const model = prepareGraph2DLinkedViews(source, {})([
      segment({ x: .03, y: .03 ** 2 }, { x: .25, y: .25 ** 2 }),
      segment({ x: .5, y: .25 }, { x: 2, y: 4 }),
    ], { min: .03, max: 2, scale: "log10" });
    expect(model.rows[0]?.coordinate).toBe(.03);
    expect(model.rows.at(-1)?.coordinate).toBe(2);
    expect(model.at(.4)).toBeNull();
    expect(model.rows.some(row => row.coordinate > .25 && row.coordinate < .5)).toBe(false);
    const selected = model.at(.731)!;
    const table = linkedTableRows(model.rows, selected);
    expect(table).toHaveLength(5);
    expect(table[2]).toBe(selected);
    expect(linkedTableRows(model.rows, model.rows[0]).filter(row => row.coordinate === .03)).toHaveLength(1);
  });

  it("draws newly exposed edges while keeping them separate from table rows and probes", () => {
    const source = explicit("f", "x^2");
    const project = prepareGraph2DLinkedViews(source, {});
    const segments = [segment({ x: -1, y: 1 }, { x: 1, y: 1 })];
    const model = project(segments, { min: -2, max: 2 }, [segment({ x: 1, y: 1 }, { x: 2, y: 4 })]);
    expect(model.axis).toMatchObject({ min: -2, max: 2 });
    expect(model.rows.at(-1)?.coordinate).toBe(1);
    expect(model.previewGroups[0]?.at(-1)).toMatchObject({ coordinate: 2, y: 4 });
    expect(model.probeAt(1.5)).toBeNull();
    const panel = renderToStaticMarkup(<Graph2DLinkedViews source={source} model={model} probe={null} />);
    expect(panel).toContain('data-testid="graph2d-linked-y"');
    expect(panel.match(/class="graph2d-linked-series"/g)).toHaveLength(6);
  });

  it("retains authored t for self-overlapping paths and withholds curvature at zero speed", () => {
    const source = { id: "path", label: "Path", kind: "parametric" as const, domain,
      xExpression: { source: "t^2", variable: "t" as const, ast: expression("t^2", ["t"]) },
      yExpression: { source: "0", variable: "t" as const, ast: expression("0", ["t"]) } };
    const segments = [segment({ x: 4, y: 0, parameter: -2 }, { x: 0, y: 0, parameter: 0 }, { x: 4, y: 0, parameter: 2 })];
    const model = prepareGraph2DLinkedViews(source, {})(segments, { min: -1, max: 5 });
    expect(model.probeAt(-1)).toEqual({ objectId: "path", x: 1, y: 0, parameter: -1 });
    expect(model.probeAt(1)).toEqual({ objectId: "path", x: 1, y: 0, parameter: 1 });
    expect(model.at(1)?.speed).toBeCloseTo(2);
    expect(model.at(1)?.acceleration).toBeCloseTo(2);
    expect(model.at(0)?.curvature).toBeNull();
  });
});
