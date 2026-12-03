import { createResultPublication, resultEvidenceRowsCsv } from "../results/resultPublication";
import type { CanonicalSurfaceDefinition, SurfaceAnalysisPayload, SurfaceChartPayload, SurfaceCurvatureFieldPayload, SurfaceDifferentialFieldPayload, SurfaceLocalProbePayload, SurfaceResultKind, SurfaceCurveResultLayer, SurfaceFeatureResultLayer, SurfaceIntegralPayload } from "./contracts";
import { getSurfaceAnalysisResult, type SurfaceAnalysisResult, type SurfaceAnalysisResultStore } from "./infrastructure";
import { presentSurfaceAnalysisResult } from "./surfaceResultPresentation";
import { qualifySurfaceLayerResult } from "./surfaceLayerQualification";
import type { DerivedSurfaceMeshRecord } from "./derivedSurfaceMesh";
import { surfaceReportSourceFormula } from "./surfaceReportSource";
import type { SurfaceConvergencePayload } from "./contracts";
import { getSurfaceAnalysisPreset, type SurfaceAnalysisPresetLayer } from "./presets";

export type SurfaceReportSectionKind = "curvature-field" | "differential-geometry" | "surface-probe" | "surface-curves" | "surface-features" | "chart-diagnostics" | "surface-integrals" | "surface-convergence" | "derived-surface-mesh";
export type SurfaceReportSection = Readonly<{
  kind: SurfaceReportSectionKind;
  status: "current" | "historical" | "unavailable";
  reason: string;
  method: string | null;
  resultVersion: number | null;
  sourceRevision: number | null;
  warnings: readonly string[];
}>;
export type SurfaceReportModel = Readonly<{
  definition: CanonicalSurfaceDefinition;
  sourceStatus: "current" | "historical" | "unavailable";
  sourceReason: string;
  sections: readonly SurfaceReportSection[];
  curvature: SurfaceCurvatureFieldPayload | null;
  differential: SurfaceDifferentialFieldPayload | null;
  probe: SurfaceLocalProbePayload | null;
  chart: SurfaceChartPayload | null;
  integrals: SurfaceIntegralPayload | null;
  convergence: SurfaceConvergencePayload | null;
  curveLayers: readonly SurfaceCurveResultLayer[];
  featureLayers: readonly SurfaceFeatureResultLayer[];
  derivedMeshes: readonly DerivedSurfaceMeshRecord[];
  validCount: number;
  uncertainCount: number;
  directionCount: number;
  preset: { id: string; label: string; outputs: readonly { layer: SurfaceAnalysisPresetLayer; available: boolean }[] } | null;
}>;

const KINDS: readonly SurfaceReportSectionKind[] = [
  "curvature-field", "differential-geometry", "surface-probe", "surface-curves", "surface-features", "chart-diagnostics", "surface-integrals", "surface-convergence", "derived-surface-mesh",
];

const matchingResult = (store: SurfaceAnalysisResultStore, definition: CanonicalSurfaceDefinition, kind: SurfaceResultKind): SurfaceAnalysisResult<SurfaceAnalysisPayload> | null => {
  const current = getSurfaceAnalysisResult<SurfaceAnalysisPayload>(store, definition.identity, kind);
  if (current) return current;
  const previous = Object.values(store.entries)
    .filter((entry) => entry.kind === kind && entry.identity.surfaceId === definition.identity.surfaceId && !!entry.payload)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return previous as SurfaceAnalysisResult<SurfaceAnalysisPayload> | undefined ?? null;
};

export function buildSurfaceReport(definition: CanonicalSurfaceDefinition, store: SurfaceAnalysisResultStore,
  derivedMeshes: readonly DerivedSurfaceMeshRecord[] = [], presetId?: string): SurfaceReportModel {
  const sourceAssessment = presentSurfaceAnalysisResult(definition, matchingResult(store, definition, "surface-definition"), store);
  const payloads = new Map<SurfaceReportSectionKind, SurfaceAnalysisPayload>();
  const sections = KINDS.map((kind): SurfaceReportSection => {
    const result = matchingResult(store, definition, kind);
    const assessment = kind === "surface-curves" || kind === "surface-features"
      ? qualifySurfaceLayerResult(definition, result, store)
      : presentSurfaceAnalysisResult(definition, result, store);
    const status = assessment.status;
    if (status === "current" && result?.payload) payloads.set(kind, result.payload);
    return { kind, status, reason: assessment.reason, method: result?.payload?.method ?? null,
      resultVersion: result?.resultVersion ?? null, sourceRevision: result?.identity.surfaceRevision ?? null,
      warnings: result?.payload?.warnings ?? [] };
  });
  const data = (kind: SurfaceReportSectionKind) => payloads.get(kind)?.data;
  const curvature = data("curvature-field");
  const differential = data("differential-geometry");
  const probe = data("surface-probe");
  const chart = data("chart-diagnostics");
  const integrals = data("surface-integrals");
  const convergence = data("surface-convergence");
  const curves = data("surface-curves");
  const features = data("surface-features");
  const field = curvature?.kind === "curvature" ? curvature : null;
  const report: SurfaceReportModel = {
    definition, sourceStatus: sourceAssessment.status, sourceReason: sourceAssessment.reason, sections, curvature: field,
    differential: differential?.kind === "differential" ? differential : null,
    probe: probe?.kind === "local-probe" ? probe : null,
    chart: chart?.kind === "chart" ? chart : null,
    integrals: integrals?.kind === "integrals" ? integrals : null,
    convergence: convergence?.kind === "convergence" ? convergence : null,
    curveLayers: curves?.kind === "curve-layers" ? curves.layers : [],
    featureLayers: features?.kind === "feature-layers" ? features.layers : [],
    derivedMeshes: derivedMeshes.filter((record) => record.identity.source.surfaceId === definition.identity.surfaceId),
    validCount: field?.validDomainCount ?? 0,
    uncertainCount: field ? field.uncertaintyMask.reduce((total, flag) => total + Number(flag !== 0), 0) : 0,
    directionCount: field ? field.directionValidityMask.reduce((total, flag) => total + Number(flag !== 0), 0) : 0,
    preset: null,
  };
  const preset = presetId && sourceAssessment.status === "current" ? getSurfaceAnalysisPreset(presetId) : null;
  if (!preset) return report;
  const hasCurve = (kind: SurfaceCurveResultLayer["layerKind"]) => report.curveLayers.some((layer) => layer.layerKind === kind && layer.state === "ready");
  const hasFeature = (kind: SurfaceFeatureResultLayer["layerKind"]) => report.featureLayers.some((layer) => layer.layerKind === kind && layer.state === "ready");
  const available: Record<SurfaceAnalysisPresetLayer, boolean> = {
    "curvature-field": report.validCount > 0,
    "principal-directions": report.directionCount > 0 || surfaceReportPrincipalDirections(report) !== null,
    "local-probe": report.probe?.valid === true,
    "tangent-frame": !!report.probe?.tangentBasis || report.differential?.validityMask[0] === 1,
    "principal-lines": hasCurve("principal-k1") && hasCurve("principal-k2"),
    ridges: hasFeature("ridge"),
    valleys: hasFeature("valley"),
    umbilics: hasFeature("umbilic"),
    "parabolic-set": hasFeature("parabolic"),
    "chart-grid": !!report.chart?.sampleCount,
    seams: !!report.chart?.domain.periodicSeams.length,
    orientation: !!report.chart?.orientationSign.some((sign) => sign !== 0),
  };
  return { ...report, preset: { id: preset.id, label: preset.label,
    outputs: preset.layers.map((layer) => ({ layer, available: available[layer] })) } };
}

/** Local principal axes are meaningful only with a valid, non-umbilic direction mask. */
export function surfaceReportPrincipalDirections(report: SurfaceReportModel): Readonly<{
  d1: readonly [number, number, number]; d2: readonly [number, number, number]; method: string;
}> | null {
  const differential = report.differential;
  if (differential?.sampleCount === 1 && differential.validityMask[0] && !differential.umbilicMask[0]) {
    const d1 = triplet(differential.principalDirections, 0);
    const d2 = triplet(differential.principalDirections, 3);
    if (d1 && d2) return { d1, d2, method: report.sections.find((section) => section.kind === "differential-geometry")?.method ?? "local differential" };
  }
  const probe = report.probe;
  if (probe?.valid && probe.classification !== "umbilic" && probe.principalDirections &&
      probe.principalDirections.flat().every(Number.isFinite)) {
    return { d1: probe.principalDirections[0], d2: probe.principalDirections[1],
      method: report.sections.find((section) => section.kind === "surface-probe")?.method ?? "local probe" };
  }
  const index = probe?.mapping.sampleIndex;
  const field = report.curvature;
  if (probe && index != null && field && index >= 0 && index < field.sampleCount && field.directionValidityMask[index] &&
      field.positions.length === field.sampleCount * 3 &&
      Math.hypot(field.positions[index * 3] - probe.position[0], field.positions[index * 3 + 1] - probe.position[1],
        field.positions[index * 3 + 2] - probe.position[2]) < 1e-4) {
    const d1 = triplet(field.principalDirections, index * 6);
    const d2 = triplet(field.principalDirections, index * 6 + 3);
    if (d1 && d2) return { d1, d2, method: "sampled curvature field" };
  }
  return null;
}

const finite = (value: number | undefined): number | null => value !== undefined && Number.isFinite(value) ? value : null;
const triplet = (values: ArrayLike<number>, offset: number): readonly [number, number, number] | null => {
  const point = [finite(values[offset]), finite(values[offset + 1]), finite(values[offset + 2])];
  return point.every((value) => value !== null) ? point as unknown as readonly [number, number, number] : null;
};

export function surfaceReportLocalValues(report: SurfaceReportModel): Readonly<Record<string, number | readonly number[] | null>> {
  const differential = report.differential;
  const valid = differential?.sampleCount === 1 && differential.validityMask[0] === 1;
  const probe = differential ? null : report.probe?.valid ? report.probe : null;
  const k1 = valid ? finite(differential.principalCurvatures[0]) : probe ? finite(probe.principalCurvatures?.[0]) : null;
  const k2 = valid ? finite(differential.principalCurvatures[1]) : probe ? finite(probe.principalCurvatures?.[1]) : null;
  const curvedness = k1 !== null && k2 !== null ? Math.sqrt(0.5 * (k1 * k1 + k2 * k2)) : null;
  const shapeIndex = k1 !== null && k2 !== null && curvedness !== null && curvedness > 1e-12
    ? Math.abs(k1 - k2) <= 1e-12 ? Math.sign(k1 + k2) : (2 / Math.PI) * Math.atan((k1 + k2) / (k1 - k2)) : null;
  return {
    Su: valid ? triplet(differential.firstDerivatives, 0) : null,
    Sv: valid ? triplet(differential.firstDerivatives, 3) : null,
    Suu: valid ? triplet(differential.secondDerivatives, 0) : null,
    Suv: valid ? triplet(differential.secondDerivatives, 3) : null,
    Svv: valid ? triplet(differential.secondDerivatives, 6) : null,
    E: valid ? finite(differential.firstFundamentalForms[0]) : probe ? finite(probe.firstFundamentalForm?.[0]) : null,
    F: valid ? finite(differential.firstFundamentalForms[1]) : probe ? finite(probe.firstFundamentalForm?.[1]) : null,
    G: valid ? finite(differential.firstFundamentalForms[2]) : probe ? finite(probe.firstFundamentalForm?.[2]) : null,
    L: valid ? finite(differential.secondFundamentalForms[0]) : probe ? finite(probe.secondFundamentalForm?.[0]) : null,
    M: valid ? finite(differential.secondFundamentalForms[1]) : probe ? finite(probe.secondFundamentalForm?.[1]) : null,
    N: valid ? finite(differential.secondFundamentalForms[2]) : probe ? finite(probe.secondFundamentalForm?.[2]) : null,
    K: valid ? finite(differential.gaussianCurvature[0]) : probe ? finite(probe.gaussianCurvature ?? undefined) : null,
    H: valid ? finite(differential.meanCurvature[0]) : probe ? finite(probe.meanCurvature ?? undefined) : null,
    k1, k2, shapeIndex, curvedness,
  };
}

/** A bounded receipt: only current qualified values enter exports or print data. */
export function createSurfaceReportEvidence(report: SurfaceReportModel) {
  const { definition, curvature, chart } = report;
  const sourceFormula = surfaceReportSourceFormula(definition);
  const local = surfaceReportLocalValues(report);
  const summary = {
    curvature: curvature ? { sampleCount: curvature.sampleCount, validCount: report.validCount,
      uncertainCount: report.uncertainCount, directionCount: report.directionCount,
      statistics: curvature.statistics, classificationCounts: curvature.classificationCounts, units: curvature.units } : null,
    local, chart: chart ? { sampleCount: chart.sampleCount, statistics: chart.statistics } : null,
    integrals: report.integrals ? { area: report.integrals.area, gaussian: report.integrals.gaussian,
      mean: report.integrals.mean, selected: report.integrals.selected, gaussBonnet: report.integrals.gaussBonnet } : null,
    convergence: report.convergence ? { scope: report.convergence.scope, method: report.convergence.method,
      rows: report.convergence.rows, reference: report.convergence.reference } : null,
    layers: [...report.curveLayers, ...report.featureLayers].map((layer) => ({ id: layer.layerId, kind: layer.layerKind,
      state: layer.state, method: layer.method, statistics: layer.statistics, warnings: layer.warnings })),
  };
  const omissions = report.sections.filter((section) => section.status !== "current").map((section) => ({ kind: section.kind, status: section.status, reason: section.reason }));
  const sourceCurrent = report.sourceStatus === "current";
  const data = sourceCurrent ? {
    curvature: report.curvature, differential: report.differential, probe: report.probe, chart: report.chart, integrals: report.integrals,
    convergence: report.convergence,
    curveLayers: report.curveLayers, featureLayers: report.featureLayers,
    derivedMeshes: report.derivedMeshes.filter((record) => record.identity.source.surfaceRevision === definition.identity.surfaceRevision &&
      record.identity.state !== "stale"),
  } : null;
  const publication = createResultPublication({ module: "surface",
    resultId: `${definition.identity.key}:surface-report:v1`,
    source: { id: definition.identity.key, revision: definition.identity.surfaceRevision, generation: null, hash: sourceCurrent ? definition.fingerprint : null },
    sourceStatus: report.sourceStatus, status: sourceCurrent ? "recorded" : "withheld",
    reason: sourceCurrent ? "Report assembled from individually qualified Surface results." : report.sourceReason,
    recordedClaim: "The report records available sampled and local Surface analysis for this source revision.",
    independentCheck: "Source freshness is checked per result; mathematical correctness is not independently verified by this report.",
    summary,
  });
  return { format: "math3d.surface-report/v1" as const, source: { identity: definition.identity, fingerprint: sourceCurrent ? definition.fingerprint : null,
    representation: definition.representation, domain: definition.domain, sampling: definition.sampling,
    units: definition.units, orientation: definition.orientation, definition: definition.source, displayFormula: sourceFormula },
    sections: report.sections, preset: sourceCurrent ? report.preset : null, omissions, publication, data };
}

const plain = (value: unknown) => ArrayBuffer.isView(value) ? Array.from(value as unknown as ArrayLike<number>) : value;
export const surfaceReportEvidenceJson = (evidence: ReturnType<typeof createSurfaceReportEvidence>): string =>
  JSON.stringify(evidence, (_key, value) => plain(value), 2) + "\n";

/** Path/value rows retain every qualified numeric sample and geometry coordinate. */
export function surfaceReportEvidenceCsv(evidence: ReturnType<typeof createSurfaceReportEvidence>): string {
  let rows: Array<readonly [string, unknown]> = [
    ["format", evidence.format], ["surfaceId", evidence.source.identity.surfaceId],
    ["sourceRevision", evidence.source.identity.surfaceRevision], ["sourceFingerprint", evidence.source.fingerprint],
    ["representation", evidence.source.representation], ["units", evidence.source.units],
    ["orientation", evidence.source.orientation], ["sections", evidence.sections],
    ["sourceFormula", evidence.source.displayFormula], ["preset", evidence.preset],
    ["omissions", evidence.omissions], ["summary", evidence.publication.summary],
    ["independentCheck", evidence.publication.assessment.independentCheck],
  ];
  const chunks: string[] = [];
  const flush = () => {
    const csv = resultEvidenceRowsCsv(rows);
    chunks.push(chunks.length ? csv.slice("field,value\r\n".length) : csv);
    rows = [];
  };
  const push = (path: string, value: unknown) => {
    rows.push([path, value]);
    if (rows.length >= 4096) flush();
  };
  const add = (path: string, value: unknown): void => {
    if (value == null) { push(path, null); return; }
    if (ArrayBuffer.isView(value) || Array.isArray(value)) {
      const entries = ArrayBuffer.isView(value) ? Array.from(value as unknown as ArrayLike<number>) : value;
      entries.forEach((entry, index) => add(`${path}[${index}]`, entry));
      return;
    }
    if (typeof value === "object") {
      Object.entries(value).forEach(([key, entry]) => add(`${path}.${key}`, entry));
      return;
    }
    push(path, value);
  };
  if (evidence.data) add("data", evidence.data);
  if (rows.length) flush();
  return chunks.join("");
}
