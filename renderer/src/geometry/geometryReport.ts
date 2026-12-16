import { geometryAnalysisIsObsolete, GEOMETRY_ANALYSIS_UPGRADE_WARNING, GEOMETRY_BASIC_METRICS_ALGORITHM } from "./analysisInfrastructure";
import { CENTER_OF_MASS_WITHHELD, ENCLOSED_VOLUME_WITHHELD, SECTION_SIDE_VOLUMES_WITHHELD,
  SECTION_VOLUME_OUTPUT_ID } from "./analysisBridge";
import type { ModuleWorkspaceFeature } from "../components/moduleWorkspaceFeatures";
import type { GeometryAnalysisResultStore } from "./analysisInfrastructure";
import type { GeometryAnalysisOutput, GeometryAnalysisPayload } from "./analysisPipeline";
import { geometryAtlasDownstream, type GeometryAtlasModel, type GeometryAtlasNode } from "./constructionLineageAtlas";
import type {GeometryEvidenceField} from "./evidenceLayers";
import {normalizeReportFigures,reportFigureFreshness,type GeometryReportFigure} from "./reportFigures";
import { sectionPlaneFromMeasurementParameters, type SectionPlane } from "./meshSection";

export type GeometryReportStatus = "current" | "stale" | "frozen" | "broken" | "running" | "unavailable";
export type GeometryReportResult = Readonly<{
  id: string;
  featureId: string;
  kind: string;
  label: string;
  sourceId: string;
  sourceLabel: string;
  sourceRevision: number;
  currentRevision: number | null;
  status: GeometryReportStatus;
  reason: string;
  method: string;
  backend: string;
  basis: string | null;
  parameterKey: string;
  selection: string | null;
  updatedAt: number;
  outputs: readonly GeometryAnalysisOutput[];
  warnings: readonly string[];
  sectionPlane?: SectionPlane;
  field?: GeometryEvidenceField;
}>;
export type GeometryReportFeature = ModuleWorkspaceFeature & Readonly<{
  resultCount: number;
  currentCount: number;
}>;
export type GeometryReportEdge = Readonly<{
  sourceId: string;
  sourceRevision: number;
  vertices: readonly [number, number];
  length: number;
}>;
export type GeometryReportSource = Readonly<{
  id: string;
  label: string;
  revision: number | null;
  status: GeometryAtlasNode["status"];
  currentResults: number;
  affectedResults: number;
  area: number | null;
  volume: number | null;
}>;
export type GeometryReportLineageGroup = Readonly<{
  sourceId: string;
  sourceLabel: string;
  sourceRevision: number | null;
  descendants: readonly GeometryAtlasNode[];
}>;
export type GeometryReportModel = Readonly<{
  selectedObjectId: string | null;
  selectedObjectName: string | null;
  selectedRevision: number | null;
  sceneObjectCount: number;
  sources: readonly GeometryReportSource[];
  features: readonly GeometryReportFeature[];
  results: readonly GeometryReportResult[];
  lineage: readonly GeometryAtlasNode[];
  lineageGroups: readonly GeometryReportLineageGroup[];
  edge: GeometryReportEdge | null;
}>;

export function restorableGeometryReportSection(
  result: GeometryReportResult | undefined, currentRevision: number | null,
): SectionPlane | null {
  if (result?.kind !== "section-analysis" || result.status !== "current" || result.sourceRevision !== currentRevision)
    return null;
  return result.sectionPlane ?? null;
}

export function hasRecordedSectionSideVolumes(result: GeometryReportResult): boolean {
  return result.kind === "section-analysis" && result.status === "current" &&
    Object.values(SECTION_VOLUME_OUTPUT_ID).every(id =>
      result.outputs.some(output => output.id === id && output.kind === "scalar" &&
        Number.isFinite(output.value) && output.value >= 0));
}

const measurementScalar = (result: GeometryReportResult | undefined, id: "area" | "volume"): number | null => {
  const output = result?.outputs.find(entry => entry.id === id);
  return output?.kind === "scalar" ? output.value : null;
};

const reportStatus = (state: string, recorded: number, current: number | null): GeometryReportStatus => {
  if (current === null) return "broken";
  if (recorded !== current || state === "stale") return "stale";
  if (state === "ready") return "current";
  if (state === "running" || state === "queued") return "running";
  return "unavailable";
};

/** A read-only projection. No analysis or regeneration is triggered by opening the report. */
export function buildGeometryReport(input: {
  features: readonly ModuleWorkspaceFeature[];
  store: GeometryAnalysisResultStore;
  atlas: GeometryAtlasModel;
  revisions: Readonly<Record<string, number>>;
  selectedObjectId: string | null;
  selectedObjectName: string | null;
  edge?: GeometryReportEdge | null;
}): GeometryReportModel {
  const sourceNodes = input.atlas.nodes.filter(node => node.lane === "source" && node.objectId);
  const sceneRevisionById = new Map(sourceNodes.map(node => [node.objectId!,
    input.revisions[node.objectId!] ?? node.currentRevision ?? 0] as const));
  const results: GeometryReportResult[] = Object.entries(input.store.entries).flatMap(([id, entry]) => {
    const payload = entry.payload as GeometryAnalysisPayload | null;
    const sourceId = entry.identity.sourceObjectId;
    if (!sceneRevisionById.has(sourceId)) return [];
    if(!payload) return [{id,featureId:`geometry.${entry.kind}`,kind:entry.kind,label:entry.kind.replaceAll("-"," "),sourceId,
      sourceLabel:entry.identity.label,sourceRevision:Number(entry.identity.revision),currentRevision:sceneRevisionById.get(sourceId)??null,
      status:"unavailable" as const,reason:entry.error??`Result state: ${entry.state}.`,method:"not completed",backend:entry.backend,
      basis:null,parameterKey:JSON.stringify(entry.parameters),selection:null,updatedAt:entry.updatedAt,outputs:[],warnings:[]}];
    const recorded = Number(payload.request.target.sourceRevision);
    const current = sceneRevisionById.get(sourceId) ?? null;
    const obsolete = geometryAnalysisIsObsolete(entry.kind, entry.parameters);
    const status = reportStatus(obsolete && entry.state === "ready" ? "stale" : entry.state, recorded, current);
    const sectionPlane = entry.kind === "section-analysis"
      ? sectionPlaneFromMeasurementParameters(payload.request.parameters) : null;
    const basis = entry.kind === "basic-metrics" || entry.kind === "topology-summary" ? "Selected object · discrete display Mesh estimate"
      : payload.request.parameters.reportBasis === "object" ? `Selected object · ${payload.request.parameters.reportFidelity==="sampled"?"sampled source derivatives":payload.request.parameters.reportFidelity==="exact-planar-regions"?"exact planar face interiors":"exact chart"} in world coordinates`
      : payload.request.parameters.reportBasis === "mesh" ? "Selected object · discrete display Mesh estimate"
      : typeof payload.request.parameters.surfaceDefinitionId === "string"
      ? `Analytic preset: ${payload.request.parameters.surfaceDefinitionId} (separate from the scene mesh)`
      : typeof payload.request.parameters.curveDefinitionId === "string"
        ? `Analytic preset: ${payload.request.parameters.curveDefinitionId} (separate from the scene mesh)` : null;
    return [{
      id, featureId: `geometry.${entry.kind}`, kind: entry.kind,
      label: entry.kind.replaceAll("-", " "), sourceId,
      sourceLabel: payload.sourceSnapshot.sourceObjectName,
      sourceRevision: recorded, currentRevision: current, status,
      reason: obsolete && status === "stale" ? GEOMETRY_ANALYSIS_UPGRADE_WARNING : status === "current" ? "Result matches the current source revision."
        : status === "stale" ? `Recorded for source r${recorded}; current source is r${current}.`
          : status === "broken" ? "Source object is absent from the scene."
            : entry.error ?? `Result state: ${entry.state}.`,
      method: payload.provenance.algorithm, backend: entry.backend, basis, parameterKey: JSON.stringify(payload.request.parameters),
      selection: payload.request.selection?.semanticEntityId ?? payload.request.selection?.entityId ?? null,
      updatedAt: entry.updatedAt,
      outputs: status === "current" ? payload.outputs : [],
      warnings: payload.warnings,
      ...(sectionPlane ? { sectionPlane } : {}),
      ...(payload.evidenceField?{field:payload.evidenceField}:{}),
    }];
  }).sort((a, b) => b.updatedAt - a.updatedAt);
  const features = input.features.map(feature => {
    const matching = results.filter(result => result.featureId === feature.id);
    const linked = input.atlas.nodes.filter(node => {
      if (feature.id === "geometry.derived-products") return node.lane === "derived";
      if (feature.id === "geometry.mesh-handoff") return node.lane === "mesh";
      if (feature.id === "geometry.lineage-atlas") return node.lane !== "source";
      if (feature.id === "geometry.impact-triage") return ["stale", "frozen", "broken", "failed"].includes(node.status);
      if (feature.id.startsWith("geometry.derived."))
        return node.lane === "derived" && node.kind === feature.id.slice("geometry.derived.".length);
      return false;
    });
    return { ...feature, resultCount: matching.length + linked.length,
      currentCount: matching.filter(result => result.status === "current").length
        + linked.filter(node => node.status === "current").length };
  });
  const sources = sourceNodes.map(node => {
    const objectId = node.objectId!;
    const related = results.filter(result => result.sourceId === objectId);
    const metrics = related.find(result=>result.kind==="basic-metrics"&&result.status==="current");
    return { id: objectId, label: node.label, revision: sceneRevisionById.get(objectId) ?? null,
      status: node.status, currentResults: related.filter(result => result.status === "current").length,
      affectedResults: related.filter(result => ["stale","broken","unavailable"].includes(result.status)).length,
      area:measurementScalar(metrics, "area"),volume:measurementScalar(metrics, "volume") };
  });
  const selectedRevision = input.selectedObjectId ? sceneRevisionById.get(input.selectedObjectId) ?? null : null;
  const lineageGroups = sources.map(source => {
    const downstream = geometryAtlasDownstream(input.atlas, `object:${source.id}`);
    return { sourceId: source.id, sourceLabel: source.label, sourceRevision: source.revision,
      descendants: input.atlas.nodes.filter(node => downstream.has(node.id)) };
  });
  return {
    selectedObjectId: input.selectedObjectId,
    selectedObjectName: input.selectedObjectName,
    selectedRevision,
    sceneObjectCount: sources.length,
    sources,
    features,
    results,
    lineage: input.atlas.nodes.filter(node => node.lane !== "source"),
    lineageGroups,
    edge: input.edge && input.edge.sourceId === input.selectedObjectId
      && input.edge.sourceRevision === selectedRevision ? input.edge : null,
  };
}

export function createGeometryReportEvidence(model: GeometryReportModel, createdAt = new Date().toISOString(),figures:readonly GeometryReportFigure[]=[]) {
  const validFigures=normalizeReportFigures(figures),imageEvidence:{figures?:GeometryReportFigure[]}=validFigures.length?{figures:validFigures}:{};
  return {
    schema: "math3d.geometry-report/v1" as const,
    createdAt,
    scope: { selectedObjectId: model.selectedObjectId, selectedObjectName: model.selectedObjectName,
      selectedRevision: model.selectedRevision, sceneObjectCount: model.sceneObjectCount },
    sources: model.sources,
    assessment: "Current Geometry source revisions are checked per analysis result. Mathematical correctness is not independently verified by this report.",
    features: model.features.map(({ id, title, detail, group, family, availability, resultCount, currentCount }) =>
      ({ id, title, detail, group, family: family ?? null, availability: availability ?? "supported",
        resultCount, currentCount })),
    results: model.results.map(({field:_field,...result}) => ({
      ...result,
      outputs: result.status === "current" ? result.outputs : [],
      omittedValues: result.status !== "current",
    })),
    lineage: model.lineage.map(({ id, label, lane, kind, status, sourceId, sourceRevision, currentRevision, reason }) =>
      ({ id, label, lane, kind, status, sourceId, sourceRevision, currentRevision, reason })),
    lineageGroups: model.lineageGroups.map(group => ({ sourceId: group.sourceId,
      descendantIds: group.descendants.map(node => node.id) })),
    selectedEdge: model.edge ? { ...model.edge, method: "display mesh vertex distance", unit: "scene-unit" } : null,
    ...imageEvidence,
  };
}
export type GeometryReportEvidence = ReturnType<typeof createGeometryReportEvidence>;

/** Present older snapshots as historical evidence without changing the stored snapshot. */
export function qualifySavedGeometryReportMeasurements(evidence: GeometryReportEvidence): GeometryReportEvidence {
  const staleBySource = new Map<string, number>();
  const staleByFeature = new Map<string, number>();
  const results = evidence.results.map(result => {
    if (result?.kind !== "basic-metrics" || result.status !== "current" || result.method === GEOMETRY_BASIC_METRICS_ALGORITHM)
      return result;
    staleBySource.set(result.sourceId, (staleBySource.get(result.sourceId) ?? 0) + 1);
    staleByFeature.set(result.featureId, (staleByFeature.get(result.featureId) ?? 0) + 1);
    return { ...result, status: "stale" as const, reason: GEOMETRY_ANALYSIS_UPGRADE_WARNING, outputs: [], omittedValues: true };
  });
  if (!staleBySource.size) return evidence;

  return {
    ...evidence,
    results,
    sources: (evidence.sources ?? []).map(source => {
      const changed = staleBySource.get(source.id);
      if (!changed) return source;
      const metrics = results.find(result => result?.sourceId === source.id &&
        result.kind === "basic-metrics" && result.status === "current");
      return {
        ...source,
        currentResults: Math.max(0, source.currentResults - changed),
        affectedResults: source.affectedResults + changed,
        area: measurementScalar(metrics, "area"),
        volume: measurementScalar(metrics, "volume"),
      };
    }),
    features: evidence.features.map(feature => ({
      ...feature, currentCount: Math.max(0, feature.currentCount - (staleByFeature.get(feature.id) ?? 0)),
    })),
  };
}

export const geometryReportEvidenceJson = (evidence: GeometryReportEvidence) =>
  JSON.stringify(qualifySavedGeometryReportMeasurements(evidence), null, 2) + "\n";

const csvCell = (value: unknown): string => {
  const raw = value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);
  const safe = /^[=+@\-\t\r]/.test(raw) && typeof value === "string" ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
};

export function geometryReportEvidenceCsv(recordedEvidence: GeometryReportEvidence): string {
  const evidence = qualifySavedGeometryReportMeasurements(recordedEvidence);
  const rows: unknown[][] = [["type", "feature", "source", "revision", "status", "quantity", "value", "unit", "method", "reason"]];
  for(const figure of normalizeReportFigures(evidence.figures))rows.push(["figure","",figure.sourceId??"scene",figure.sourceRevision,reportFigureFreshness(figure,evidence.sources??[]),
    figure.sourceLabel,figure.view,"",figure.fingerprint??"viewer capture",figure.caption]);
  for (const source of evidence.sources ?? []) rows.push(["source", "", source.id, source.revision, source.status,
    source.label, source.currentResults, "current results", "scene", `${source.affectedResults} affected results`]);
  for (const feature of evidence.features) rows.push(["feature", feature.id, "", "", feature.availability,
    feature.title, feature.currentCount, "current results", "registry", feature.detail]);
  for (const result of evidence.results) {
    if (!result.outputs.length) rows.push(["analysis", result.featureId, result.sourceId, result.sourceRevision,
      result.status, result.label, "", "", result.method, result.reason]);
    if (result.kind === "basic-metrics" && result.status === "current") {
      for (const [prefix, label] of [[ENCLOSED_VOLUME_WITHHELD, "Enclosed volume"], [CENTER_OF_MASS_WITHHELD, "Center of mass"]]) {
        const withheld = result.warnings.find(warning => warning.startsWith(prefix));
        if (withheld) rows.push(["warning", result.featureId, result.sourceId, result.sourceRevision,
          result.status, label, "", "", result.method, withheld]);
      }
    }
    if (result.kind === "section-analysis" && result.status === "current") {
      const withheld = result.warnings.find(warning => warning.startsWith(SECTION_SIDE_VOLUMES_WITHHELD));
      if (withheld) rows.push(["warning", result.featureId, result.sourceId, result.sourceRevision,
        result.status, "Section side volumes", "", "", result.method, withheld]);
    }
    if (result.sectionPlane?.origin && result.sectionPlane.normal) {
      const { origin, normal } = result.sectionPlane;
      rows.push(
        ["section-plane", result.featureId, result.sourceId, result.sourceRevision, result.status,
          "Section plane origin (world)", [origin.x, origin.y, origin.z], "scene-unit", result.method, result.reason],
        ["section-plane", result.featureId, result.sourceId, result.sourceRevision, result.status,
          "Section plane normal (world)", [normal.x, normal.y, normal.z], "", result.method, result.reason],
      );
    }
    for (const output of result.outputs) {
      const value = output.kind === "curve" ? { points: output.points, closed: output.closed }
        : output.kind === "table" ? { columns: output.columns, rows: output.rows } : output.value;
      rows.push(["analysis", result.featureId, result.sourceId, result.sourceRevision, result.status,
        output.label, value, output.unit ?? "", result.method, result.reason]);
    }
  }
  for (const node of evidence.lineage) rows.push(["lineage", node.kind, node.sourceId ?? "", node.sourceRevision ?? "",
    node.status, node.label, "", "", node.lane, node.reason ?? ""]);
  for (const group of evidence.lineageGroups ?? []) for (const descendantId of group.descendantIds)
    rows.push(["lineage-path", "", group.sourceId, "", "", descendantId, "", "", "downstream", ""]);
  if (evidence.selectedEdge) rows.push(["selection", "geometry.edge-length", evidence.selectedEdge.sourceId,
    evidence.selectedEdge.sourceRevision, "current", `Edge ${evidence.selectedEdge.vertices.join("–")}`,
    evidence.selectedEdge.length, evidence.selectedEdge.unit, evidence.selectedEdge.method, "Live selected edge"]);
  return rows.map(row => row.map(csvCell).join(",")).join("\n") + "\n";
}
