import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createGraph2DDocument, createEmptyGraph2DDocument, applyGraph2DAuthoring, analyzeGraph2DCriticalPoints, Graph2DPointTableStore,
  graph2DPointDomain, analyzeGraph2DRegression, parseGraph2DExpression, sampleGraph2DExplicit } from "@math3d/core";
import { formatGraph2DTick, projectGraph2DGrid } from "./gridProjection";
import { Graph2DPlot } from "./Graph2DPlot";
import { Graph2DSeriesLegend } from "./Graph2DSeriesLegend";

describe("Graph2D render projection", () => {
  it("shows a linked Field row independently of the local selected probe", () => {
    const display = createEmptyGraph2DDocument("linked-cursor").display;
    const svg = renderToStaticMarkup(<Graph2DPlot display={display} size={{ width: 640, height: 480 }}
      series={[]} selectedProbe={{ objectId: "local", x: 1, y: 1 }}
      linkedCursorProbe={{ objectId: "field-line", x: 0, y: 0, rowId: "row_65" }} />);
    expect(svg).toContain("graph2d-probe-selected");
    expect(svg).toContain("graph2d-probe-linked");
  });
  it("produces stable major/minor ticks and readable labels", () => {
    const grid = projectGraph2DGrid({ xMin: -4, xMax: 4, yMin: -3, yMax: 3, aspect: "free" }, { width: 800, height: 600 });
    expect(grid.verticalMajor.map((tick) => tick.label)).toEqual(["-4", "-3", "-2", "-1", "0", "1", "2", "3", "4"]);
    expect(grid.xAxis).toBe(300);
    expect(grid.yAxis).toBe(400);
    expect(grid.verticalMinor.length).toBeGreaterThan(grid.verticalMajor.length);
    expect(formatGraph2DTick(-0)).toBe("0");
    expect(formatGraph2DTick(1e-7)).toBe("1e-7");
  });

  it("renders clipped artifact paths with source style without parsing expressions", () => {
    const parsed = parseGraph2DExpression("x");
    if (!parsed.ok) throw new Error("Invalid fixture expression");
    const document = createGraph2DDocument({ stableKey: "plot-fixture", source: { objects: [{ id: "line", kind: "explicit-cartesian",
      label: "Line", expression: { source: "x", variable: "x", ast: parsed.ast },
      domain: { min: -2, max: 2, includeMin: true, includeMax: true } }], variables: [], assumptions: [] } });
    const display = { ...document.display, viewport: { xMin: -4, xMax: 4, yMin: -3, yMax: 3, aspect: "free" as const } };
    const size = { width: 800, height: 600 };
    const artifact = sampleGraph2DExplicit({ ast: parsed.ast, domain: document.source.objects[0]!.domain,
      viewport: display.viewport, width: size.width, height: size.height, policy: display.sampling });
    const svg = renderToStaticMarkup(<Graph2DPlot display={display} size={size} series={[{ objectId: "line", artifact, style: display.objects[0]! }]} />);
    expect(svg).toContain('data-graph2d-path="line"');
    expect(svg).toContain('stroke="#2563eb"');
    expect(svg).toContain('M200.00,500.00');
    expect(svg).toContain('600.00,100.00');
    expect(svg).toContain('clipPath');
  });
  it("clips solid strokes in both displayed axes and leaves log-domain gaps open", () => {
    const display = { ...createEmptyGraph2DDocument("mixed-scale-plot").display,
      viewport: { xMin: 0, xMax: 4, yMin: 1, yMax: 100, aspect: "free" as const, yScale: "log10" as const } };
    const points = [
      { x: -1, y: 10 }, { x: 1, y: 10 }, { x: 1.5, y: 0 },
      { x: 2, y: 1000 }, { x: 3, y: 10 }, { x: 5, y: 10 },
    ];
    const artifact = { kind: "point-series" as const, mode: "line" as const, state: "ready" as const,
      points: [], segments: [{ points, openStart: false, openEnd: false }],
      samplerVersion: 1 as const, converged: true, samplesEvaluated: points.length, diagnostics: [] };
    const style = { objectId: "clipped", visible: true, color: "#2563eb", lineWidth: 2, lineStyle: "solid" as const };
    const svg = renderToStaticMarkup(<Graph2DPlot display={display} size={{ width: 200, height: 100 }}
      series={[{ objectId: "clipped", artifact, style }]} />);
    expect(svg).toContain('data-graph2d-path="clipped" d="M0.00,50.00L50.00,50.00M125.00,0.00L150.00,50.00L200.00,50.00"');
  });

  it("renders a smoothing spline without requesting polynomial confidence-band coordinates", () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ id: `row_${i + 1}`, x: i / 39, y: Math.sin(i / 39) }));
    const table = new Graph2DPointTableStore().publish(rows);
    const base = createEmptyGraph2DDocument("spline-plot");
    const document = createGraph2DDocument({ ...applyGraph2DAuthoring(base, { type: "create-point-series", draft: { label: "Data", table,
      domain: graph2DPointDomain(rows), mode: "points", style: { color: "#2563eb", lineStyle: "solid", lineWidth: 2, visible: true } } }),
      stableKey: "spline-plot" });
    const regression = analyzeGraph2DRegression({ document, objectId: document.source.objects[0]!.id, rows, model: "spline", smoothing: .001 });
    const data = { kind: "point-series" as const, mode: "line" as const, state: "ready" as const,
      points: rows.map(row => ({ x: row.x, y: row.y, rowId: row.id })),
      segments: [{ points: rows.map(row => ({ x: row.x, y: row.y })), openStart: false, openEnd: false }],
      samplerVersion: 1 as const, converged: true, samplesEvaluated: rows.length, diagnostics: [] };
    const svg = renderToStaticMarkup(<Graph2DPlot display={document.display} size={{ width: 640, height: 480 }}
      series={[{ objectId: document.source.objects[0]!.id, artifact: data, style: document.display.objects[0]! }]} regression={regression} />);
    expect(svg).toContain('data-testid="graph2d-regression-overlay"');
    expect(svg).toContain('<path');
    expect(svg).not.toContain('<polygon');
    expect(svg.indexOf('data-testid="graph2d-regression-overlay"')).toBeGreaterThan(svg.indexOf('data-graph2d-series-markers='));
    expect(svg).toContain('stroke="#b45309" stroke-width="3"');
  });
  it("renders an exponential fit without requesting unavailable confidence bands", () => {
    const rows = Array.from({ length: 21 }, (_, i) => ({ id: `row_${i + 1}`, x: i / 5,
      y: 3 * Math.exp(-.7 * i / 5) }));
    const table = new Graph2DPointTableStore().publish(rows);
    const base = createEmptyGraph2DDocument("exponential-plot");
    const document = createGraph2DDocument({ ...applyGraph2DAuthoring(base, { type: "create-point-series", draft: {
      label: "Decay", table, domain: graph2DPointDomain(rows), mode: "points",
      style: { color: "#2563eb", lineStyle: "solid", lineWidth: 2, visible: true } } }), stableKey: "exponential-plot" });
    const regression = analyzeGraph2DRegression({ document, objectId: document.source.objects[0]!.id,
      rows, model: "exponential-decay", initial: { amplitude: 2, rate: .3 } });
    const svg = renderToStaticMarkup(<Graph2DPlot display={document.display} size={{ width: 640, height: 480 }}
      series={[]} regression={regression} />);
    expect(svg).toContain('data-testid="graph2d-regression-overlay"');
    expect(svg).not.toContain('<polygon');
    expect(svg).toContain('stroke="#b45309" stroke-width="3"');
  });
  it("bounds marker DOM for a dense line without removing its sampled path", () => {
    const points = Array.from({ length: 1025 }, (_, index) => ({ x: index / 1024, y: index / 1024,
      rowId: `row_${index + 1}` }));
    const artifact = { kind: "point-series" as const, mode: "line" as const, state: "ready" as const,
      points, segments: [{ points, openStart: false, openEnd: false }], samplerVersion: 1 as const,
      converged: true, samplesEvaluated: points.length, diagnostics: [] };
    const display = createEmptyGraph2DDocument("dense-markers").display;
    const style = { objectId: "dense", visible: true, color: "#2563eb", lineWidth: 2, lineStyle: "solid" as const };
    const svg = renderToStaticMarkup(<Graph2DPlot display={display} size={{ width: 640, height: 480 }}
      series={[{ objectId: "dense", artifact, style }]} />);
    expect(svg.match(/data-row-id=/g)?.length).toBeLessThanOrEqual(513);
    expect(svg).toContain('data-row-id="row_1"');
    expect(svg).toContain('data-row-id="row_1025"');
    expect(svg).toContain('data-graph2d-path="dense"');
  });
  it("marks unresolved scan intervals behind the axes", () => {
    const display = createEmptyGraph2DDocument("unresolved-plot").display;
    const svg = renderToStaticMarkup(<Graph2DPlot display={display} size={{ width: 640, height: 480 }}
      series={[]} unresolvedIntervals={[{ min: -1, max: 1, reason: "undefined" }]} />);
    expect(svg).toContain('data-testid="graph2d-unresolved-bands"');
    expect(svg).toContain('data-unresolved-reason="undefined"');
    expect(svg.indexOf('data-testid="graph2d-unresolved-bands"')).toBeLessThan(svg.indexOf('class="graph2d-axis"'));
  });
  it("draws only recorded numerical critical candidates with distinct shapes", () => {
    const parsed = parseGraph2DExpression("x^3-3*x");
    if (!parsed.ok) throw new Error("Invalid fixture expression");
    const document = createGraph2DDocument({ stableKey: "critical-visuals", source: { objects: [{
      id: "cubic", kind: "explicit-cartesian", label: "Cubic", expression: {
        source: "x^3-3*x", variable: "x", ast: parsed.ast }, domain: {
          min: -3, max: 3, includeMin: true, includeMax: true },
    }], variables: [], assumptions: [] } });
    const analysis = analyzeGraph2DCriticalPoints({ document, objectId: "cubic",
      interval: { min: -3, max: 3 }, maxEvaluations: 12000 });
    const svg = renderToStaticMarkup(<Graph2DPlot display={document.display} size={{ width: 800, height: 600 }}
      series={[]} criticalPoints={analysis} />);
    expect(analysis.candidates.length).toBeGreaterThan(0);
    expect(svg.match(/data-kind=/g)?.length).toBe(analysis.candidates.length);
    expect(svg).toContain('data-testid="graph2d-critical-markers"');
    expect(svg).toContain("approximate numerical candidate");
    expect(svg).not.toContain("certified candidate");
    expect(svg).toContain("<circle");
    expect(svg).toContain("<path");
  });
  it("labels authored and saved derivative series without changing authored styles", () => {
    const parsed = parseGraph2DExpression("x^2");
    if (!parsed.ok) throw new Error("Invalid fixture expression");
    const base = createGraph2DDocument({ stableKey: "legend-visuals", source: { objects: [{
      id: "curve", kind: "explicit-cartesian", label: "Parabola", expression: {
        source: "x^2", variable: "x", ast: parsed.ast }, domain: {
          min: -3, max: 3, includeMin: true, includeMax: true },
    }], variables: [], assumptions: [] } });
    const document = applyGraph2DAuthoring(base, { type: "create-saved-derivative",
      sourceObjectId: "curve", order: 2, fallback: "none", tolerance: 1e-5 });
    const html = renderToStaticMarkup(<Graph2DSeriesLegend document={document}
      selectedId={document.selection.objectId} onSelect={() => {}} />);
    expect(html).toContain("Parabola");
    expect(html).toContain("Second derivative");
    expect(html).toContain("#0f766e");
    expect(html).toContain('data-line-style="dotted"');
  });
});
