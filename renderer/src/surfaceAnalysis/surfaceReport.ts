import { createResultPublication, resultEvidenceRowsCsv } from "../results/resultPublication";
import type { CanonicalSurfaceDefinition, SurfaceAnalysisPayload, SurfaceChartPayload, SurfaceCurvatureFieldPayload, SurfaceDifferentialFieldPayload, SurfaceLocalProbePayload, SurfaceResultKind, SurfaceCurveResultLayer, SurfaceFeatureResultLayer } from "./contracts";
import { getSurfaceAnalysisResult, type SurfaceAnalysisResult, type SurfaceAnalysisResultStore } from "./infrastructure";
import { presentSurfaceAnalysisResult } from "./surfaceResultPresentation";
import { qualifySurfaceLayerResult } from "./surfaceLayerQualification";

export type SurfaceReportSectionKind = "curvature-field" | "differential-geometry" | "surface-probe" | "surface-curves" | "surface-features" | "chart-diagnostics";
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
  curveLayers: readonly SurfaceCurveResultLayer[];
  featureLayers: readonly SurfaceFeatureResultLayer[];
  validCount: number;
  uncertainCount: number;
  directionCount: number;
}>;

const KINDS: readonly SurfaceReportSectionKind[] = [
  "curvature-field", "differential-geometry", "surface-probe", "surface-curves", "surface-features", "chart-diagnostics",
];

const matchingResult = (store: SurfaceAnalysisResultStore, definition: CanonicalSurfaceDefinition, kind: SurfaceResultKind): SurfaceAnalysisResult<SurfaceAnalysisPayload> | null => {
  const current = getSurfaceAnalysisResult<SurfaceAnalysisPayload>(store, definition.identity, kind);
  if (current) return current;
  const previous = Object.values(store.entries)
    .filter((entry) => entry.kind === kind && entry.identity.surfaceId === definition.identity.surfaceId && !!entry.payload)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return previous as SurfaceAnalysisResult<SurfaceAnalysisPayload> | undefined ?? null;
};

export function buildSurfaceReport(definition: CanonicalSurfaceDefinition, store: SurfaceAnalysisResultStore): SurfaceReportModel {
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
  const curves = data("surface-curves");
  const features = data("surface-features");
  const field = curvature?.kind === "curvature" ? curvature : null;
  return {
    definition, sourceStatus: sourceAssessment.status, sourceReason: sourceAssessment.reason, sections, curvature: field,
    differential: differential?.kind === "differential" ? differential : null,
    probe: probe?.kind === "local-probe" ? probe : null,
    chart: chart?.kind === "chart" ? chart : null,
    curveLayers: curves?.kind === "curve-layers" ? curves.layers : [],
    featureLayers: features?.kind === "feature-layers" ? features.layers : [],
    validCount: field?.validDomainCount ?? 0,
    uncertainCount: field ? field.uncertaintyMask.reduce((total, flag) => total + Number(flag !== 0), 0) : 0,
    directionCount: field ? field.directionValidityMask.reduce((total, flag) => total + Number(flag !== 0), 0) : 0,
  };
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
    k1: valid ? finite(differential.principalCurvatures[0]) : probe ? finite(probe.principalCurvatures?.[0]) : null,
    k2: valid ? finite(differential.principalCurvatures[1]) : probe ? finite(probe.principalCurvatures?.[1]) : null,
  };
}

/** A bounded receipt: only current qualified values enter exports or print data. */
export function createSurfaceReportEvidence(report: SurfaceReportModel) {
  const { definition, curvature, chart } = report;
  const local = surfaceReportLocalValues(report);
  const summary = {
    curvature: curvature ? { sampleCount: curvature.sampleCount, validCount: report.validCount,
      uncertainCount: report.uncertainCount, directionCount: report.directionCount,
      statistics: curvature.statistics, classificationCounts: curvature.classificationCounts, units: curvature.units } : null,
    local, chart: chart ? { sampleCount: chart.sampleCount, statistics: chart.statistics } : null,
    layers: [...report.curveLayers, ...report.featureLayers].map((layer) => ({ id: layer.layerId, kind: layer.layerKind,
      state: layer.state, method: layer.method, statistics: layer.statistics, warnings: layer.warnings })),
  };
  const omissions = report.sections.filter((section) => section.status !== "current").map((section) => ({ kind: section.kind, status: section.status, reason: section.reason }));
  const sourceCurrent = report.sourceStatus === "current";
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
    units: definition.units, orientation: definition.orientation, definition: definition.source },
    sections: report.sections, omissions, publication };
}

export const surfaceReportEvidenceJson = (evidence: ReturnType<typeof createSurfaceReportEvidence>): string => JSON.stringify(evidence, null, 2) + "\n";
export const surfaceReportEvidenceCsv = (evidence: ReturnType<typeof createSurfaceReportEvidence>): string => resultEvidenceRowsCsv([
  ["format", evidence.format], ["surfaceId", evidence.source.identity.surfaceId], ["sourceRevision", evidence.source.identity.surfaceRevision],
  ["sourceFingerprint", evidence.source.fingerprint], ["representation", evidence.source.representation],
  ["units", evidence.source.units], ["orientation", evidence.source.orientation], ["sections", evidence.sections],
  ["omissions", evidence.omissions], ["summary", evidence.publication.summary], ["independentCheck", evidence.publication.assessment.independentCheck],
]);
