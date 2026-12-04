import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { adaptCurveDefinition, createCurveAnalysisResultStore } from "../curveAnalysis/infrastructure";
import { createCurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { applyCurveAnalysisPreset, beginCurveAnalysisPreset, createCurveResultLifecycleState,
  deriveCurveResultCards, saveCurveResultReference } from "../curveAnalysis/resultLifecycle";
import { CurveReportsPanel } from "./CurveReportsPanel";

const definition = adaptCurveDefinition({ id: "report", revision: 1, label: "Parabola",
  representation: "parametric", dimension: 2,
  domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false },
  expressions: { x: "t", y: "t^2" }, sampling: { strategy: "uniform-parameter", tolerance: 0.01 },
  units: { position: "m", parameter: "s", angle: "rad" },
});
const begun = beginCurveAnalysisPreset(createCurveResultLifecycleState(), definition, "curvature-lab");
const applied = applyCurveAnalysisPreset({ state: begun, store: createCurveAnalysisResultStore(),
  definition, points: [{ x: 0, y: 0, z: 0 }, { x: 0.5, y: 0.25, z: 0 }, { x: 1, y: 1, z: 0 }], now: 1 });
const card = deriveCurveResultCards(applied.store, definition, applied.state)[0]!;
const workspace = saveCurveResultReference(createCurveAnalysisWorkspaceDocument(), card);
const render = (source = definition, store = applied.store, document = workspace) =>
  renderToStaticMarkup(<CurveReportsPanel definition={source} store={store} lifecycle={applied.state}
    workspace={document} onWorkspaceChange={() => {}} onOpenAnalysis={() => {}} />);

describe("Curve reports", () => {
  it("includes the recorded summary and provenance for current results", () => {
    const html = render();
    expect(html).toContain('data-testid="curve-report-measurements"');
    expect(html).toContain("Math3D Curve Core");
    expect(html).toContain("no proven error bound");
    expect(html).toContain('data-publication-status="recorded"');
  });
  it("withholds the summary when the source revision changes", () => {
    const html = render({ ...definition, identity: { ...definition.identity, curveRevision: 2 } });
    expect(html).toContain('data-evidence-status="historical"');
    expect(html).not.toContain('data-testid="curve-report-measurements"');
    expect(html).toContain('data-publication-status="withheld"');
  });
  it("shows saved references without inventing restored result values", () => {
    const html = render(definition, createCurveAnalysisResultStore());
    expect(html).toContain("Saved reference only");
    expect(html).toContain('data-evidence-status="unavailable"');
    expect(html).not.toContain("Export selected result JSON");
    expect(html).not.toContain('data-testid="curve-report-measurements"');
  });
  it("limits reports to the active Curve", () => {
    const html = render({ ...definition, identity: { ...definition.identity, curveId: "another" } });
    expect(html).toContain("No results for this Curve");
    expect(html).not.toContain('data-testid="curve-report-detail"');
  });
});
