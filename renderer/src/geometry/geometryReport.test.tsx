import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MODULE_WORKSPACE_FEATURES, geometryWorkspaceDestinationForFeature } from "../components/moduleWorkspaceFeatures";
import { GeometryReportPanel } from "../components/GeometryReportPanel";
import { createGeometryAnalysisRegistry, createGeometryAnalysisResultStore, GEOMETRY_ANALYSIS_IMPLEMENTATION_VERSION, GEOMETRY_BASIC_METRICS_ALGORITHM, GEOMETRY_BASIC_METRICS_IMPLEMENTATION_VERSION, GEOMETRY_SECTION_IMPLEMENTATION_VERSION, type GeometryAnalysisResultStore } from "./analysisInfrastructure";
import { createGeometryAnalysisSnapshot, type GeometrySectionAnalysisSummary } from "./analysisBridge";
import { createGeometryAnalysisRequest, executeGeometryAnalysisRequest } from "./analysisPipeline";
import type { GeometryAtlasModel, GeometryAtlasNode } from "./constructionLineageAtlas";
import { buildGeometryReport, createGeometryReportEvidence, geometryReportEvidenceCsv, geometryReportEvidenceJson, hasRecordedSectionSideVolumes, qualifySavedGeometryReportMeasurements, restorableGeometryReportSection } from "./geometryReport";

const source: GeometryAtlasNode = { id: "object:box", label: "Box", lane: "source", kind: "geometry-object",
  status: "current", objectId: "box", currentRevision: 2 };
const atlas: GeometryAtlasModel = { nodes: [source, { id: "product:mesh", label: "Box mesh", lane: "mesh",
  kind: "Mesh handoff", status: "frozen", sourceId: "box", sourceRevision: 1, currentRevision: 2 }],
  edges: [], byId: new Map([[source.id, source]]) };
const result = (kind: string, revision: number, id: string, label: string, value: number) => ({
  kind, variant: "default", state: "ready", identity: { key: `geometry:box@${revision}`, revision: String(revision),
    label: "Box", sourceLabel: "Geometry object Box", sourceObjectId: "box", snapshotId: `box-r${revision}` },
  createdAt: 1, updatedAt: revision, parameters: { geometryImplementationVersion: GEOMETRY_ANALYSIS_IMPLEMENTATION_VERSION,
    ...(kind === "basic-metrics" ? { basicMetricsImplementationVersion: GEOMETRY_BASIC_METRICS_IMPLEMENTATION_VERSION } : {}) },
  error: null, progress: null, dependencies: [],
  parameterHash: "", resultVersion: 1, computeTimeMs: 1, backend: "test backend",
  payload: { request: { target: { sourceRevision: revision }, parameters: {} },
    sourceSnapshot: { sourceObjectName: "Box" }, outputs: [{ id, label, kind: "scalar", value, unit: "scene-unit²" }],
    warnings: [], provenance: { algorithm: kind === "basic-metrics" ? GEOMETRY_BASIC_METRICS_ALGORITHM : "test method" } },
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
    expect(evidence.sources).toEqual([{ id: "box", label: "Box", revision: 2, status: "current", currentResults: 1, affectedResults: 1, area:6, volume:null }]);
    expect(evidence.features.map(feature => feature.id)).toEqual(MODULE_WORKSPACE_FEATURES.geometry.map(feature => feature.id));
    expect(evidence.results.find(entry => entry.kind === "basic-metrics")?.outputs[0]).toMatchObject({ label: "Area", value: 6 });
    expect(evidence.results.find(entry => entry.kind === "surface-analysis")).toMatchObject({ status: "stale", omittedValues: true, outputs: [] });
    expect(geometryReportEvidenceCsv(evidence)).toContain("Area");
    expect(geometryReportEvidenceCsv(evidence)).not.toContain("99");
    expect(evidence.selectedEdge).toMatchObject({ vertices: [2, 4], length: 1.25, method: "display mesh vertex distance" });
    expect(evidence.lineage[0]).toMatchObject({ status: "frozen", sourceRevision: 1 });
    expect(evidence.lineageGroups).toEqual([{ sourceId: "box", descendantIds: [] }]);
  });

  it("exports the recorded world plane and qualifies it against the current source", () => {
    const sourceRecord = result("section-analysis", 2, "section-area", "Section enclosed area", 2 * Math.SQRT2);
    const planeOrigin = [3.5, -2, 5.5];
    const planeNormal = [Math.SQRT1_2, 0, Math.SQRT1_2];
    const build = (parameters: Record<string, unknown>, revision = 2, sourceExists = true) => {
      const entry = {
        ...sourceRecord,
        parameters: { ...sourceRecord.parameters, sectionImplementationVersion: GEOMETRY_SECTION_IMPLEMENTATION_VERSION },
        payload: { ...sourceRecord.payload, request: { ...sourceRecord.payload.request, parameters } },
      };
      return buildGeometryReport({
        features: [], store: { version: 2, history: [], entries: { section: entry } } as unknown as GeometryAnalysisResultStore,
        atlas: sourceExists ? atlas : { nodes: [], edges: [], byId: new Map() },
        revisions: { box: revision }, selectedObjectId: "box", selectedObjectName: "Box",
      });
    };
    const measured = build({ planeOrigin, planeNormal });
    const section = measured.results[0];
    const plane = {
      origin: { x: 3.5, y: -2, z: 5.5 },
      normal: { x: Math.SQRT1_2, y: 0, z: Math.SQRT1_2 },
    };
    expect(restorableGeometryReportSection(section, 2)).toEqual(plane);
    expect(restorableGeometryReportSection(section, 3)).toBeNull();
    expect(restorableGeometryReportSection(section, null)).toBeNull();
    const evidence = createGeometryReportEvidence(measured);
    expect(evidence.results[0].sectionPlane).toEqual(plane);
    const csv = geometryReportEvidenceCsv(evidence);
    expect(csv).toContain('"Section plane origin (world)","[3.5,-2,5.5]","scene-unit"');
    expect(csv).toContain(`"Section plane normal (world)","${JSON.stringify(planeNormal)}",""`);

    const stale = build({ planeOrigin, planeNormal }, 3).results[0];
    expect(stale).toMatchObject({ status: "stale", sectionPlane: plane, outputs: [] });
    expect(restorableGeometryReportSection(stale, 3)).toBeNull();
    expect(build({ planeOrigin, planeNormal }, 2, false).results).toEqual([]);
    expect(restorableGeometryReportSection(undefined, 2)).toBeNull();

    for (const parameters of [
      { planeNormal }, { planeOrigin, planeNormal: [0, 0, 0] },
      { planeOrigin: [3.5, Infinity, 5.5], planeNormal },
      { planeOrigin: [3.5, -2], planeNormal },
    ]) {
      const current = build(parameters).results[0];
      expect(current.status).toBe("current");
      expect(current.outputs[0].id).toBe("section-area");
      expect(restorableGeometryReportSection(current, 2)).toBeNull();
    }
  });

  it("exports a qualified volume split across an empty section and withholds it after a source edit", () => {
    const snapshot = createGeometryAnalysisSnapshot({
      mesh: { label: "Box", positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
        indices: Uint32Array.of(0, 1, 2), source: { kind: "detachedMesh" } },
      sourceObjectId: "box", sourceObjectName: "Box", snapshotSequence: 1,
    });
    const planeOrigin = [0, 0, 0], planeNormal = [1, 0, 0];
    const record = (sideVolumes?: GeometrySectionAnalysisSummary["sideVolumes"], store = createGeometryAnalysisResultStore()) =>
      executeGeometryAnalysisRequest({
        store, registry: createGeometryAnalysisRegistry(), snapshot,
        request: createGeometryAnalysisRequest({
          id: "section", kind: "section-analysis", snapshot, sourceRevision: 2, domain: "curve",
          requestedOutputs: ["scalar", "summary", "warning"],
          parameters: { planeOrigin, planeNormal, ...(sideVolumes ? { includeSideVolumes: true, reportBasis: "mesh" } : {}) },
        }),
        context: { sectionSummary: { sectionLength: 0, sectionEnclosedArea: 0, sideVolumes } },
      });
    const report = (store: GeometryAnalysisResultStore, revision = 2) => buildGeometryReport({
      features: [], store, atlas, revisions: { box: revision }, selectedObjectId: "box", selectedObjectName: "Box",
    });
    const without = record();
    const recorded = record({ positive: 1, negative: 8 }, without.store);
    expect(recorded.cacheHit).toBe(false);
    const current = report(recorded.store);
    const split = current.results.find(hasRecordedSectionSideVolumes)!;
    expect(split.outputs).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "section-area", value: 0 }),
      { id: "section-positive-volume", label: "Positive-side volume", kind: "scalar", value: 1, unit: "scene-unit³" },
      { id: "section-negative-volume", label: "Negative-side volume", kind: "scalar", value: 8, unit: "scene-unit³" },
    ]));
    expect(restorableGeometryReportSection(split, 2)).toEqual({
      origin: { x: 0, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 },
    });
    const evidence = createGeometryReportEvidence(current);
    const json = JSON.parse(geometryReportEvidenceJson(evidence));
    expect(json.results.find((result: { id: string }) => result.id === split.id).outputs).toEqual(split.outputs);
    expect(geometryReportEvidenceCsv(evidence)).toContain('"Negative-side volume","8","scene-unit³"');

    const stale = report(recorded.store, 3).results.find(result => result.id === split.id)!;
    expect(stale).toMatchObject({ status: "stale", outputs: [] });
    expect(hasRecordedSectionSideVolumes(stale)).toBe(false);
    expect(restorableGeometryReportSection(stale, 3)).toBeNull();

    const refusal = report(record({ reason: "The boundary is open." }).store);
    expect(refusal.results[0].warnings).toContain("Section side volumes withheld. The boundary is open.");
    expect(refusal.results[0].outputs.map(output => output.id)).toEqual(["section-length", "section-area"]);
    const refusalEvidence = createGeometryReportEvidence(refusal);
    expect(geometryReportEvidenceCsv(refusalEvidence)).toContain("Section side volumes withheld. The boundary is open.");
    expect(geometryReportEvidenceJson(refusalEvidence)).not.toContain("section-positive-volume");
  });

  it("labels saved vertex centroid reports stale without modifying the record", () => {
    const current = createGeometryReportEvidence(model);
    const base = current.results.find(result => result.kind === "basic-metrics")!;
    const recorded = {
      ...current,
      results: [{ ...base, method: "triangulated-object-metrics-v3", outputs: [
        ...base.outputs, { id: "centroid", label: "Centroid", kind: "point" as const, value: [0, 0, -0.6] as const, unit: "scene-unit" },
      ] }, ...current.results.filter(result => result !== base)],
    };
    const qualified = qualifySavedGeometryReportMeasurements(recorded);
    expect(qualified.results[0]).toMatchObject({
      status: "stale", reason: expect.stringContaining("Recompute"), outputs: [], omittedValues: true,
    });
    expect(qualified.sources[0]).toMatchObject({ area: null, volume: null, currentResults: 0, affectedResults: 2 });
    expect(geometryReportEvidenceJson(recorded)).not.toContain("-0.6");
    expect(geometryReportEvidenceCsv(recorded)).not.toContain("-0.6");
    expect(recorded.results[0]).toMatchObject({ status: "current", omittedValues: false });
    expect(recorded.results[0].outputs.at(-1)).toMatchObject({ id: "centroid", value: [0, 0, -0.6] });
  });

  it("marks previously published multi-component volume as stale in exports", () => {
    const current = createGeometryReportEvidence(model);
    const previous = {
      ...current,
      results: current.results.map(entry => entry.kind === "basic-metrics" ? {
        ...entry,
        method: "triangulated-object-metrics-v4",
        outputs: [...entry.outputs, { id: "volume", label: "Volume", kind: "scalar" as const, value: 7, unit: "scene-unit³" }],
      } : entry),
      sources: current.sources.map(entry => ({ ...entry, volume: 7 })),
    };
    const validated = qualifySavedGeometryReportMeasurements(previous);
    expect(validated.results.find(entry => entry.kind === "basic-metrics")).toMatchObject({ status: "stale", outputs: [] });
    expect(validated.sources[0].volume).toBeNull();
    expect(geometryReportEvidenceJson(previous)).not.toContain('"value": 7');
    expect(geometryReportEvidenceCsv(previous)).not.toContain('"Volume","7"');
  });

  it("exports the volume refusal while preserving current surface measurements", () => {
    const evidence = createGeometryReportEvidence(model);
    const refusal = "Enclosed volume withheld: The boundary has intersecting triangles.";
    const updated = { ...evidence, results: evidence.results.map(result => result.kind === "basic-metrics"
      ? { ...result, warnings: [refusal] } : result) };
    const csv = geometryReportEvidenceCsv(updated);
    expect(csv).toContain('"Area","6"');
    expect(csv).toContain(refusal);
    expect(geometryReportEvidenceJson(updated)).toContain(refusal);
  });

  it("renders analysis, lineage and registry with a selected-edge distinction", () => {
    const html = renderToStaticMarkup(<GeometryReportPanel model={model} viewerImage={null} savedReports={[]} notice="" onClose={() => {}}
      onSelectObject={() => {}} onFocusObject={() => {}} onSelectResult={() => {}} onOpenAtlas={() => {}}
      onOpenFeature={() => {}} onComputeSection={() => {}} onSave={() => {}} onExport={() => {}} onExportSaved={() => {}} onPrint={() => {}} />);
    expect(html).toContain('data-testid="geometry-report"');
    expect(html).toContain('data-testid="geometry-report-selected-edge"');
    expect(html).toContain("Surface differential");
    expect(html).not.toContain("99.0000");
    expect(html).toContain("Recorded values withheld");
    expect(html).toContain("Feature coverage");
  });

  it("withholds an edge pick from an older topology revision", () => {
    const next = buildGeometryReport({ features: MODULE_WORKSPACE_FEATURES.geometry, store, atlas,
      revisions: {}, selectedObjectId: "box", selectedObjectName: "Box",
      edge: { sourceId: "box", sourceRevision: 1, vertices: [2, 4], length: 1.25 } });
    expect(next.edge).toBeNull();
    expect(next.selectedRevision).toBe(2);
    expect(next.results.find(entry => entry.kind === "surface-analysis")?.status).toBe("stale");
    expect(next.features.find(feature => feature.id === "geometry.mesh-handoff")?.resultCount).toBe(1);
  });

  it("lists every scene object even when only one has analysis", () => {
    const second: GeometryAtlasNode = { id: "object:torus", label: "Torus", lane: "source", kind: "geometry-object",
      status: "current", objectId: "torus", currentRevision: 3 };
    const scene = buildGeometryReport({ features: MODULE_WORKSPACE_FEATURES.geometry, store,
      atlas: { ...atlas, nodes: [...atlas.nodes, second] }, revisions: { box: 2, torus: 3 },
      selectedObjectId: "box", selectedObjectName: "Box" });
    expect(scene.sceneObjectCount).toBe(2);
    expect(scene.lineageGroups.map(group => group.sourceId)).toEqual(["box", "torus"]);
    expect(scene.sources).toMatchObject([
      { id: "box", currentResults: 1, affectedResults: 1 },
      { id: "torus", revision: 3, currentResults: 0, affectedResults: 0 },
    ]);
    expect(geometryReportEvidenceCsv(createGeometryReportEvidence(scene))).toContain('"source","","torus"');
  });

  it("groups an operation, produced object and Mesh handoff beneath their source", () => {
    const operation: GeometryAtlasNode = { id: "operation:box:cut", label: "Cut", lane: "operation",
      kind: "operation", status: "current", objectId: "box" };
    const produced: GeometryAtlasNode = { id: "object:cut", label: "Cut body", lane: "source",
      kind: "geometry-object", status: "current", objectId: "cut" };
    const mesh: GeometryAtlasNode = { id: "mesh-relation:cut", label: "Analysis Mesh", lane: "mesh",
      kind: "Mesh handoff", status: "current", sourceId: "cut" };
    const scene = buildGeometryReport({ features: MODULE_WORKSPACE_FEATURES.geometry, store,
      atlas: { nodes: [source, operation, produced, mesh], byId: new Map(), edges: [
        { sourceId: source.id, targetId: operation.id, relation: "operation-input" },
        { sourceId: operation.id, targetId: produced.id, relation: "produces" },
        { sourceId: produced.id, targetId: mesh.id, relation: "mesh handoff" },
      ] }, revisions: { box: 2, cut: 0 }, selectedObjectId: "box", selectedObjectName: "Box" });
    expect(scene.lineageGroups.map(group => [group.sourceId, group.descendants.map(node => node.id)])).toEqual([
      ["box", [operation.id, produced.id, mesh.id]], ["cut", [mesh.id]],
    ]);
  });

  it("does not count results left by a previous scene", () => {
    const other: GeometryAtlasNode = { id: "object:new", label: "New object", lane: "source", kind: "geometry-object",
      status: "current", objectId: "new" };
    const next = buildGeometryReport({ features: MODULE_WORKSPACE_FEATURES.geometry, store,
      atlas: { nodes: [other], edges: [], byId: new Map([[other.id, other]]) }, revisions: {},
      selectedObjectId: "new", selectedObjectName: "New object" });
    expect(next.sources).toMatchObject([{ id: "new", revision: 0, currentResults: 0, affectedResults: 0 }]);
    expect(next.results).toHaveLength(0);
    expect(createGeometryReportEvidence(next).results).toHaveLength(0);
  });
  it("retains failed analysis reasons and object attention counts in saved evidence",()=>{
    const failed={...store,entries:{...store.entries,failed:{...store.entries.area,kind:"surface-analysis",state:"error",payload:null,error:"No reliable curvature vertices"}}} as GeometryAnalysisResultStore;
    const next=buildGeometryReport({features:MODULE_WORKSPACE_FEATURES.geometry,store:failed,atlas,revisions:{box:2},selectedObjectId:"box",selectedObjectName:"Box"});
    const evidence=createGeometryReportEvidence(next);
    expect(evidence.results.find(result=>result.id==="failed")).toMatchObject({status:"unavailable",reason:"No reliable curvature vertices",outputs:[],omittedValues:true});
    expect(next.sources[0].affectedResults).toBe(2);
  });
});
