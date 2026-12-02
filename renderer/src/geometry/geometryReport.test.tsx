import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MODULE_WORKSPACE_FEATURES, geometryWorkspaceDestinationForFeature } from "../components/moduleWorkspaceFeatures";
import { GeometryReportPanel } from "../components/GeometryReportPanel";
import type { GeometryAnalysisResultStore } from "./analysisInfrastructure";
import type { GeometryAtlasModel, GeometryAtlasNode } from "./constructionLineageAtlas";
import { buildGeometryReport, createGeometryReportEvidence, geometryReportEvidenceCsv } from "./geometryReport";

const source: GeometryAtlasNode = { id: "object:box", label: "Box", lane: "source", kind: "geometry-object",
  status: "current", objectId: "box", currentRevision: 2 };
const atlas: GeometryAtlasModel = { nodes: [source, { id: "product:mesh", label: "Box mesh", lane: "mesh",
  kind: "Mesh handoff", status: "frozen", sourceId: "box", sourceRevision: 1, currentRevision: 2 }],
  edges: [], byId: new Map([[source.id, source]]) };
const result = (kind: string, revision: number, id: string, label: string, value: number) => ({
  kind, variant: "default", state: "ready", identity: { key: `geometry:box@${revision}`, revision: String(revision),
    label: "Box", sourceLabel: "Geometry object Box", sourceObjectId: "box", snapshotId: `box-r${revision}` },
  createdAt: 1, updatedAt: revision, parameters: {}, error: null, progress: null, dependencies: [],
  parameterHash: "", resultVersion: 1, computeTimeMs: 1, backend: "test backend",
  payload: { request: { target: { sourceRevision: revision }, parameters: {} },
    sourceSnapshot: { sourceObjectName: "Box" }, outputs: [{ id, label, kind: "scalar", value, unit: "scene-unit²" }],
    warnings: [], provenance: { algorithm: "test method" } },
});

describe("Geometry Report", () => {
  const store = { version: 2, history: [], entries: {
    area: result("basic-metrics", 2, "area", "Area", 6),
    oldCurvature: result("surface-analysis", 1, "K", "Gaussian curvature", 99),
  } } as unknown as GeometryAnalysisResultStore;
  const model = buildGeometryReport({ features: MODULE_WORKSPACE_FEATURES.geometry, store, atlas,
    revisions: { box: 2 }, selectedObjectId: "box", selectedObjectName: "Box",
    edge: { sourceId: "box", sourceRevision: 2, vertices: [2, 4], length: 1.25 } });

  it("includes every registry feature and only current analysis values in exported evidence", () => {
    expect(geometryWorkspaceDestinationForFeature("geometry.report").report).toBe(true);
    expect(geometryWorkspaceDestinationForFeature("geometry.report-export").report).toBe(true);
    const evidence = createGeometryReportEvidence(model, "2026-01-01T00:00:00Z");
    expect(evidence.features.map(feature => feature.id)).toEqual(MODULE_WORKSPACE_FEATURES.geometry.map(feature => feature.id));
    expect(evidence.results.find(entry => entry.kind === "basic-metrics")?.outputs[0]).toMatchObject({ label: "Area", value: 6 });
    expect(evidence.results.find(entry => entry.kind === "surface-analysis")).toMatchObject({ status: "stale", omittedValues: true, outputs: [] });
    expect(geometryReportEvidenceCsv(evidence)).toContain("Area");
    expect(geometryReportEvidenceCsv(evidence)).not.toContain("99");
    expect(evidence.selectedEdge).toMatchObject({ vertices: [2, 4], length: 1.25, method: "display mesh vertex distance" });
    expect(evidence.lineage[0]).toMatchObject({ status: "frozen", sourceRevision: 1 });
  });

  it("renders analysis, lineage and registry with a selected-edge distinction", () => {
    const html = renderToStaticMarkup(<GeometryReportPanel model={model} viewerImage={null} savedReports={[]} notice="" onClose={() => {}}
      onSelectObject={() => {}} onSelectResult={() => {}} onOpenAtlas={() => {}}
      onOpenFeature={() => {}} onSave={() => {}} onExport={() => {}} onExportSaved={() => {}} onPrint={() => {}} />);
    expect(html).toContain('data-testid="geometry-report"');
    expect(html).toContain('data-testid="geometry-report-selected-edge"');
    expect(html).toContain("Surface differential");
    expect(html).not.toContain("99.0000");
    expect(html).toContain("Historical values withheld");
    expect(html).toContain("Feature coverage");
  });

  it("withholds an edge pick from an older topology revision and retains broken analysis history", () => {
    const next = buildGeometryReport({ features: MODULE_WORKSPACE_FEATURES.geometry, store, atlas,
      revisions: {}, selectedObjectId: "box", selectedObjectName: "Box",
      edge: { sourceId: "box", sourceRevision: 1, vertices: [2, 4], length: 1.25 } });
    expect(next.edge).toBeNull();
    expect(next.results.every(entry => entry.status === "broken" && entry.outputs.length === 0)).toBe(true);
    expect(next.features.find(feature => feature.id === "geometry.mesh-handoff")?.resultCount).toBe(1);
  });
});
