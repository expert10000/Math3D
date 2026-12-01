import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SurfaceAnalysisReportPanel, SurfaceReportViewerBar } from "../components/SurfaceAnalysisReport";
import { adaptSurfaceDefinition, createSurfaceAnalysisRegistry, createSurfaceAnalysisRequest, createSurfaceAnalysisResultStore, getSurfaceAnalysisDefinition,
  invalidateSurfaceAnalysisResult, publishSurfaceAnalysisResult } from "./infrastructure";
import { createSurfaceCurvatureField, createSurfaceCurvaturePayload } from "./surfaceCurvature";
import { createSurfaceDifferentialPayload } from "./differentialGeometry";
import { defaultSurfaceReportProbe, evaluateSurfaceReportDifferential } from "./surfaceReportDifferential";
import { buildSurfaceReport, createSurfaceReportEvidence, surfaceReportEvidenceCsv, surfaceReportEvidenceJson, surfaceReportLocalValues } from "./surfaceReport";
import { createSurfaceAnalysisWorkspaceDocument, parseSurfaceAnalysisWorkspace, serializeSurfaceAnalysisWorkspace } from "./persistence";

const domain = { kind: "parameter" as const, u: { min: -Math.PI, max: Math.PI, periodic: true }, v: { min: -2, max: 2 } };
const source = (familyId: string, revision = 1) => adaptSurfaceDefinition({ id: "report-source", revision, label: familyId,
  representation: "parametric", familyId, expressions: { x: `preset:${familyId}:x`, y: `preset:${familyId}:y`, z: `preset:${familyId}:z` }, domain });
const publish = (definition: ReturnType<typeof source>, field: ReturnType<typeof createSurfaceCurvatureField>) => {
  const registry = createSurfaceAnalysisRegistry();
  let store = publishSurfaceAnalysisResult({ store: createSurfaceAnalysisResultStore(), registry,
    request: createSurfaceAnalysisRequest({ requestId: "definition", kind: "surface-definition", definition, domain: "surface", method: "surface-sampling" }),
    payload: { version: 1, surfaceId: definition.identity.surfaceId, surfaceRevision: definition.identity.surfaceRevision,
      representation: definition.representation, method: "surface-sampling", units: definition.units,
      orientation: definition.orientation, warnings: [], data: { kind: "summary" as const, values: { available: true } } }, now: 1 });
  store = publishSurfaceAnalysisResult({ store, registry,
    request: createSurfaceAnalysisRequest({ requestId: "curvature", kind: "curvature-field", definition, domain: "surface", method: "surface-sampling" }),
    payload: createSurfaceCurvaturePayload({ definition, method: "surface-sampling", field }), now: 2 });
  return { store, registry };
};

describe("Surface report evidence", () => {
  it("joins current sampled curvature and exact sphere derivatives while omitting umbilic directions", () => {
    const definition = source("sphere");
    const point = evaluateSurfaceReportDifferential({ definition, parameter: [0, Math.PI / 2], position: [1, 0, 0] });
    expect(point?.method).toBe("analytic");
    expect(point?.masks.valid).toBe(true);
    expect(point?.masks.umbilic).toBe(true);
    expect(point?.principalDirections).toBeNull();
    const field = createSurfaceCurvatureField({ sampleCount: 2, K: [1, 1], H: [-1, -1], k1: [-1, -1], k2: [-1, -1] });
    const { registry, store: first } = publish(definition, field);
    const store = publishSurfaceAnalysisResult({ store: first, registry,
      request: createSurfaceAnalysisRequest({ requestId: "differential", kind: "differential-geometry", definition, domain: "point", method: "analytic" }),
      payload: createSurfaceDifferentialPayload({ definition, method: "analytic", samples: [point!] }), now: 3 });
    const report = buildSurfaceReport(definition, store);
    expect(report.validCount).toBe(2);
    expect(report.directionCount).toBe(0);
    expect(report.sections.find((section) => section.kind === "curvature-field")?.method).toBe("surface-sampling");
    expect(report.sections.find((section) => section.kind === "differential-geometry")?.method).toBe("analytic");
    expect(surfaceReportLocalValues(report).Su).toBeTruthy();
    expect(createSurfaceReportEvidence(report).publication.summary?.curvature?.statistics.K?.count).toBe(2);
    const html = renderToStaticMarkup(<><SurfaceReportViewerBar report={report} selectedField="K" onSelectField={() => {}} onClose={() => {}} />
      <SurfaceAnalysisReportPanel report={report} selectedField="K" selectedSampleIndex={0} viewerImage={null} chartLinked={false}
        onSelectField={() => {}} onSelectRegion={() => {}} onSelectChartRegion={() => {}} onToggleLayer={() => {}}
        onProbe={() => {}} onComputeCurvature={() => {}} onComputeChart={() => {}} onCollectFeatures={() => {}}
        onSave={() => {}} onExport={() => {}} onPrint={() => {}} /></>);
    expect(html).toContain('data-testid="surface-report-map-K"');
    expect(html).toContain("Probe &amp; derivatives");
    expect(html).toContain("sampled distribution");
    expect(html).toContain("F-GEO-006-01");
  });

  it("labels a catenoid numerical and withholds rank-deficient or unavailable sources", () => {
    const catenoid = source("catenoid");
    const point = evaluateSurfaceReportDifferential({ definition: catenoid, parameter: [0, 0], position: [1, 0, 0] });
    expect(point?.method).toBe("numerical-derivatives");
    expect(point?.gaussianCurvature).toBeCloseTo(-1, 2);
    expect(point?.meanCurvature).toBeCloseTo(0, 2);
    const degenerate = adaptSurfaceDefinition({ id: "degenerate", revision: 1, label: "Degenerate",
      representation: "parametric", expressions: { x: "u", y: "0", z: "0" }, domain });
    const invalid = evaluateSurfaceReportDifferential({ definition: degenerate, parameter: [0, 0], position: [0, 0, 0] });
    expect(invalid?.masks.valid).toBe(false);
    const implicit = adaptSurfaceDefinition({ id: "implicit", revision: 1, label: "Implicit", representation: "implicit",
      formula: "x^2+y^2+z^2-1", domain: { kind: "spatial-bounds", min: [-1, -1, -1], max: [1, 1, 1] } });
    expect(evaluateSurfaceReportDifferential({ definition: implicit, parameter: [0, 0], position: [1, 0, 0] })).toBeNull();
  });

  it("finds an interior torus point without positioned viewer samples", () => {
    const definition = adaptSurfaceDefinition({ id: "param:torus", revision: 2, label: "Torus", representation: "parametric",
      familyId: "torus", expressions: { x: "preset:torus:x", y: "preset:torus:y", z: "preset:torus:z" },
      domain: { kind: "parameter", u: { min: 0, max: 2 * Math.PI }, v: { min: 0, max: 2 * Math.PI } } });
    const probe = defaultSurfaceReportProbe(definition);
    expect(probe).not.toBeNull();
    expect(evaluateSurfaceReportDifferential({ definition, parameter: probe!.parameter, position: probe!.position })?.masks.valid).toBe(true);
  });

  it("withholds old curvature values after a source invalidation in JSON and CSV", () => {
    const definition = source("catenoid");
    const field = createSurfaceCurvatureField({ sampleCount: 1, K: [-1], H: [0], k1: [1], k2: [-1] });
    const { store } = publish(definition, field);
    const historical = invalidateSurfaceAnalysisResult(store, definition.identity, "surface-definition", "default", 3);
    const report = buildSurfaceReport(definition, historical);
    expect(report.sections.find((section) => section.kind === "curvature-field")?.status).toBe("historical");
    expect(report.curvature).toBeNull();
    const evidence = createSurfaceReportEvidence(report);
    expect(evidence.publication.summary).toBeNull();
    expect(surfaceReportEvidenceJson(evidence)).not.toContain('"K": -1');
    expect(surfaceReportEvidenceCsv(evidence)).not.toContain('"K":-1');
    expect(evidence.omissions.some((entry) => entry.kind === "curvature-field")).toBe(true);
    expect(evidence.publication.assessment.status).toBe("withheld");
    expect(evidence.source.fingerprint).toBeNull();
  });

  it("keeps report dependency optional and reopens v1 saved report references", () => {
    expect(getSurfaceAnalysisDefinition(createSurfaceAnalysisRegistry(), "surface-report")?.dependencies).toEqual([{ kind: "surface-definition" }]);
    const definition = source("sphere");
    const document = createSurfaceAnalysisWorkspaceDocument({ definitions: [definition], savedResults: [{
      id: "saved:report", resultKey: `${definition.identity.key}:surface-report:default`, kind: "surface-report",
      variant: "default", identity: definition.identity, label: "Surface report", visible: true,
    }] });
    expect(parseSurfaceAnalysisWorkspace(serializeSurfaceAnalysisWorkspace(document)).savedResults[0].kind).toBe("surface-report");
    const legacy = createSurfaceAnalysisWorkspaceDocument({ definitions: [definition] });
    expect(parseSurfaceAnalysisWorkspace(serializeSurfaceAnalysisWorkspace(legacy)).savedResults).toEqual([]);
  });
});
