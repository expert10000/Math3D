import { describe, expect, it } from "vitest";
import { analyzeCurveDifferentialGeometry, type Curve2D, type Curve3D } from "@math3d/core";
import { adaptCurveDefinition } from "./infrastructure";
import { analyzeCurveDiagnostics } from "./diagnostics";
import { createCurveReport, curveReportCsv, curveReportHtml, curveReportMarkdown, type CurveReportEvidence } from "./curveReport";
import { buildCurveReportVisualizations, projectCurveReportPoint } from "./curveReportVisualizations";

export const reportCircle: Curve2D = {
  id: "report-circle", name: "Unit circle", dimension: 2, kind: "parametric",
  domain: { tMin: 0, tMax: 2 * Math.PI, closed: true, periodic: true },
  eval: t => ({ x: Math.cos(t), y: Math.sin(t) }),
  derivative: t => ({ x: -Math.sin(t), y: Math.cos(t) }),
  secondDerivative: t => ({ x: -Math.cos(t), y: -Math.sin(t) }),
  thirdDerivative: t => ({ x: Math.sin(t), y: -Math.cos(t) }),
};
export const reportDefinition = adaptCurveDefinition({ id: reportCircle.id, revision: 1,
  label: "Unit circle", representation: "parametric", dimension: 2,
  domain: { parameter: "t", min: 0, max: 2 * Math.PI, closed: true, periodic: true },
  expressions: { x: "cos(t)", y: "sin(t)" }, units: { position: "m", parameter: "s", angle: "rad" },
});
export function reportEvidence(curve: Curve2D | Curve3D = reportCircle): CurveReportEvidence {
  const field = analyzeCurveDifferentialGeometry(curve, { sampleCount: 65, units: { position: "m", parameter: "s" } });
  return { identity: reportDefinition.identity, field,
    diagnostics: analyzeCurveDiagnostics({ identity: reportDefinition.identity, curve, field }),
    points: field.points.map(point => point.position), arcLength: 2 * Math.PI,
    arcLengthMethod: "Analytic test fixture", sampledArcLength: 6.28, arcLengthTableEntries: 65,
    samplingStatistics: null, samplingErrors: [], probeParameter: Math.PI / 2, errors: [] };
}
const findTable = (report: ReturnType<typeof createCurveReport>, caption: string) =>
  report.sections.flatMap(section => section.tables).find(table => table.caption === caption)!;

describe("Complete Curve analysis report", () => {
  it("includes measured circle quantities, source expressions, frames, and full sample data without a preset", () => {
    const report = createCurveReport(reportDefinition, reportEvidence(), 0);
    const geometry = findTable(report, "Geometric measurements");
    expect(geometry.rows.find(row => row[0] === "Arc length")?.[1]).toBeCloseTo(2 * Math.PI, 10);
    const metrics = findTable(report, "Sampled metric statistics");
    expect(metrics.rows.find(row => row[0] === "Curvature κ")?.[2]).toBeCloseTo(1, 8);
    expect(metrics.rows.find(row => row[0] === "Radius of curvature")?.[2]).toBeCloseTo(1, 8);
    expect(findTable(report, "Frame and turning evidence").rows.find(row => row[0] === "Turning number estimate")?.[1]).toBeCloseTo(1, 5);
    expect(findTable(report, "Differential samples").rows.length).toBeGreaterThanOrEqual(65);
    expect(findTable(report, "Source expressions").rows).toContainEqual(["x", "cos(t)"]);
    expect(report.plots.some(plot => plot.key === "curvature")).toBe(true);
  });
  it("retains nonzero helix torsion", () => {
    const helix: Curve3D = { ...reportCircle, dimension: 3,
      eval: t => ({ x: Math.cos(t), y: Math.sin(t), z: t / 2 }),
      derivative: t => ({ x: -Math.sin(t), y: Math.cos(t), z: 0.5 }),
      secondDerivative: t => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }),
      thirdDerivative: t => ({ x: Math.sin(t), y: -Math.cos(t), z: 0 }),
    };
    const definition = { ...reportDefinition, dimension: 3 as const };
    const report = createCurveReport(definition, reportEvidence(helix));
    expect(findTable(report, "Sampled metric statistics").rows.find(row => row[0] === "Torsion τ")?.[2]).toBeCloseTo(0.4, 8);
  });
  it("leaves the radius and Frenet frame unavailable for a straight line", () => {
    const line: Curve2D = { ...reportCircle, domain: { tMin: 0, tMax: 1 },
      eval: t => ({ x: t, y: 0 }), derivative: () => ({ x: 1, y: 0 }),
      secondDerivative: () => ({ x: 0, y: 0 }), thirdDerivative: () => ({ x: 0, y: 0 }) };
    const report = createCurveReport(reportDefinition, reportEvidence(line));
    expect(findTable(report, "Sampled metric statistics").rows.find(row => row[0] === "Radius of curvature")?.slice(1, 4)).toEqual([null, null, null]);
    expect(findTable(report, "Point, derivatives, and frame").rows.find(row => row[0] === "Frenet normal N")?.[1]).toBeNull();
  });
  it("withholds all computed tables when the source or diagnostic revision differs", () => {
    const evidence = reportEvidence();
    for (const stale of [
      { ...evidence, identity: { ...evidence.identity, curveRevision: 0 } },
      { ...evidence, diagnostics: { ...evidence.diagnostics, identity: { ...evidence.identity, key: "other" } } },
    ]) {
      const report = createCurveReport(reportDefinition, stale);
      expect(report.status).toBe("unavailable");
      expect(report.sections.flatMap(section => section.tables)).toHaveLength(0);
      expect(report.plots).toHaveLength(0);
      expect(report.visualizations).toHaveLength(0);
    }
  });
  it("retains polyline samples without inventing smooth differential values", () => {
    const report = createCurveReport(reportDefinition, { ...reportEvidence(), field: null });
    expect(findTable(report, "Rendered positions").rows.length).toBeGreaterThan(0);
    expect(findTable(report, "Differential samples").rows).toHaveLength(0);
    expect(report.plots).toHaveLength(0);
  });
  it("exports matching tables, source revision, safe HTML plots, and valid Markdown tables", () => {
    const report = createCurveReport({ ...reportDefinition, identity: { ...reportDefinition.identity, label: '<script>alert("x")</script> | test' } }, reportEvidence(), 0);
    const html = curveReportHtml(report), markdown = curveReportMarkdown(report), csv = curveReportCsv(report);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('<svg role="img"');
    expect(html).toContain("Differential samples");
    expect(markdown).toContain("| Property | Value |\n| --- | --- |\n");
    expect(csv).toContain('"provenance","source","revision","1"');
    expect(csv).toContain("Differential sample data / Differential samples");
    expect(JSON.parse(JSON.stringify(report)).source.curveRevision).toBe(1);
  });
});

describe("Curve report visual appendix", () => {
  it("draws the unit circle's computed osculating circle and orthogonal frame", () => {
    const report = createCurveReport(reportDefinition, reportEvidence(), 0);
    const circle = report.visualizations.find(figure => figure.id === "osculating-circle")!;
    const center = circle.markers.find(marker => marker.label === "C")!.point;
    expect(Math.hypot(center.x, center.y, center.z)).toBeLessThan(1e-8);
    expect(circle.paths[1].points).toHaveLength(97);
    for (const point of circle.paths[1].points) expect(Math.hypot(point!.x - center.x, point!.y - center.y, point!.z - center.z)).toBeCloseTo(1, 8);
    const frame = report.visualizations.find(figure => figure.id === "frame-frenet")!;
    expect(frame.arrows).toHaveLength(3);
    for (const arrow of frame.arrows) expect(Math.hypot(arrow.direction.x, arrow.direction.y, arrow.direction.z)).toBeCloseTo(1, 8);
    const [a, b] = frame.arrows.map(arrow => arrow.direction);
    expect(a.x * b.x + a.y * b.y + a.z * b.z).toBeCloseTo(0, 8);
  });
  it("keeps figures unavailable when source evidence is stale", () => {
    const evidence = reportEvidence();
    expect(buildCurveReportVisualizations(reportDefinition, { ...evidence,
      identity: { ...evidence.identity, curveRevision: 7 } })).toEqual([]);
  });
  it("uses genuine coordinate projections and equal isometric axis scales", () => {
    expect(projectCurveReportPoint({ x: 1, y: 2, z: 3 }, "xz")).toEqual({ x: 1, y: 3 });
    expect(projectCurveReportPoint({ x: 1, y: 2, z: 3 }, "yz")).toEqual({ x: 2, y: 3 });
    const axes = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }];
    for (const axis of axes) {
      const point = projectCurveReportPoint(axis, "isometric");
      expect(Math.hypot(point.x, point.y)).toBeCloseTo(Math.sqrt(2 / 3), 10);
    }
  });
  it("does not invent a straight line's osculating circle or Frenet normal", () => {
    const line: Curve2D = { ...reportCircle, domain: { tMin: 0, tMax: 1 },
      eval: t => ({ x: t, y: 0 }), derivative: () => ({ x: 1, y: 0 }),
      secondDerivative: () => ({ x: 0, y: 0 }), thirdDerivative: () => ({ x: 0, y: 0 }) };
    const figures = buildCurveReportVisualizations(reportDefinition, reportEvidence(line));
    expect(figures.find(figure => figure.id === "frame-frenet")!.arrows.map(arrow => arrow.label)).toEqual(["T"]);
    expect(figures.find(figure => figure.id === "osculating-circle")!.unavailableReason).toBe("Undefined osculating circle");
  });
  it("breaks the curve at a failed position-continuity check", () => {
    const evidence = reportEvidence();
    evidence.diagnostics.continuity = [{ parameter: Math.PI, c0: false, c1: false, c2: false,
      g1: false, g2: false, positionError: 1, firstDerivativeError: 1, secondDerivativeError: 1,
      tangentAngle: null, curvatureError: null }];
    const curve = buildCurveReportVisualizations(reportDefinition, evidence).find(figure => figure.id === "curve-geometry")!;
    expect(curve.paths[0].points).toContain(null);
    expect(curve.svg.match(/M[\d.-]+,[\d.-]+/g)!.length).toBeGreaterThan(1);
  });
  it("keeps degenerate projections and extreme coordinates finite in SVG output", () => {
    const evidence = reportEvidence();
    for (const projection of ["xy", "xz", "yz", "isometric"] as const)
      for (const figure of buildCurveReportVisualizations(reportDefinition, evidence, projection))
        expect(figure.svg).not.toMatch(/NaN|Infinity/);
    const figures = buildCurveReportVisualizations(reportDefinition, { ...evidence, field: null,
      points: [{ x: -Number.MAX_VALUE, y: 0, z: 0 }, { x: Number.MAX_VALUE, y: 0, z: 0 }] });
    expect(figures[0].svg).toContain("too large to display");
    expect(figures[0].svg).not.toMatch(/NaN|Infinity/);
  });
  it("embeds the same self-contained figures in human and machine exports", () => {
    const report = createCurveReport(reportDefinition, reportEvidence(), 0, { projection: "xz" });
    expect(report.visualizations.length).toBeGreaterThanOrEqual(8);
    expect(curveReportHtml(report)).toContain('id="curve-report-visualizations"');
    for (const figure of report.visualizations) {
      expect(curveReportHtml(report)).toContain(figure.svg);
      expect(curveReportMarkdown(report)).toContain(figure.svg);
      expect(figure.sourceKey).toBe(report.source.key);
      expect(figure.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    }
    expect(JSON.parse(JSON.stringify(report)).visualizations[0].projection).toBe("xz");
  });
});
