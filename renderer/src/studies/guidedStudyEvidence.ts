import {
  ANALYSIS_RESULT_SCHEMA_VERSION, createAnalysisResultEnvelope, createStableDocumentId, isAnalysisResultCurrent, isStructuralHash,
  normalizeAnalysisResultEnvelope, structuralHash,
  type AnalysisOperationProvenance, type AnalysisResultEnvelope, type AnalysisResultStatus,
  type CanonicalJsonValue, type ScientificSourceGeneration,
} from "@math3d/core";

export type GuidedStudyEvidence = {
  source: ScientificSourceGeneration;
  status: AnalysisResultStatus;
  method: string;
  settings: AnalysisOperationProvenance["parameters"];
  coverage: Readonly<Record<string, CanonicalJsonValue>>;
  coordinateFrame: string;
  units: Readonly<Record<string, string>>;
  warnings: readonly string[];
  elapsedMs: number;
  tolerance?: NonNullable<AnalysisResultEnvelope["provenance"]["numericContext"]>["tolerance"];
};

export function studySnapshotSource(key: string, fingerprint: string, revision = 1): ScientificSourceGeneration {
  return {
    documentId: createStableDocumentId("study-source", key), revision, generation: revision,
    structuralHash: isStructuralHash(fingerprint) ? fingerprint : structuralHash(fingerprint),
  };
}

export function encodeGuidedStudyReport(module: "Mesh" | "Graph" | "Curves", stage: string, report: object,
  input: GuidedStudyEvidence): string {
  // Keep the existing download fields and bind their JSON representation, including explicit null gaps.
  if (Object.hasOwn(report, "evidence")) throw new TypeError("Study report evidence is reserved for the scientific envelope.");
  const details = JSON.parse(JSON.stringify({ schema: "math3d.study-report/v1", module, provider: "Math3D native", stage, ...report }));
  const detailHash = structuralHash(details);
  const operation = { type: "guided." + module.toLowerCase(), algorithm: input.method, algorithmVersion: "1",
    parameters: { stage, ...input.settings } };
  const content: Omit<AnalysisResultEnvelope, "resultId" | "schemaVersion"> = {
    status: input.status,
    provenance: { source: input.source, operation, engine: { name: "Math3D native", version: "guided-study/1" },
      elapsedMs: input.elapsedMs, numericContext: { precision: { binaryBits: 53 },
        ...(input.tolerance && { tolerance: input.tolerance }) } },
    summary: { coordinateFrame: input.coordinateFrame, units: input.units, coverage: input.coverage, detailHash },
    warnings: [...new Set(input.warnings)].filter(Boolean).slice(0, 50).map(warning => warning.slice(0, 500)),
    diagnostics: [], artifacts: [],
  };
  const evidence = createAnalysisResultEnvelope({ ...content,
    resultId: `study.${module.toLowerCase()}.${structuralHash({ schemaVersion: ANALYSIS_RESULT_SCHEMA_VERSION, ...content }).slice(7)}` });
  return JSON.stringify({ ...details, evidence }, null, 2);
}

export function readGuidedStudyReport(value: unknown, current: ScientificSourceGeneration | null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { evidence, ...details } = value as Record<string, unknown>;
  const { schema, module, stage } = details;
  if (schema !== "math3d.study-report/v1" || !["Mesh", "Graph", "Curves"].some(name => module === name) ||
      typeof module !== "string" || typeof stage !== "string") return null;
  const normalized = normalizeAnalysisResultEnvelope(evidence);
  if (!normalized.ok) return null;
  const result = normalized.value;
  const { operation } = result.provenance;
  const { resultId, ...content } = result;
  try {
    const detailHash = structuralHash(details);
    if (result.summary.detailHash !== detailHash || operation.type !== "guided." + module.toLowerCase() ||
        operation.parameters.stage !== stage || resultId !==
        `study.${module.toLowerCase()}.${structuralHash(content).slice(7)}`) return null;
  } catch { return null; }
  return { details, result, freshness: current === null ? "snapshot" : isAnalysisResultCurrent(result, current) ? "current" : "stale" } as const;
}
