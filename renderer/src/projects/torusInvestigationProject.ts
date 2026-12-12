import {
  canonicalJsonStringify, createAnalysisResultEnvelope, createDocumentIdentity, createMath3DProject,
  createMixedWorkspaceDocument, createStableDocumentId, createSurfaceDocument, matchesScientificSourceGeneration,
  type AnalysisResultEnvelope, type MixedWorkspaceDocument, type SurfaceDocument, type SurfaceDocumentSource,
} from "@math3d/core";
import {
  isWolframTorusInput, WOLFRAM_TORUS_OPERATION, WOLFRAM_TORUS_TOLERANCE, type WolframTorusInput,
} from "@math3d/core/wolframTorusContract";
import {
  MAX_TORUS_RETAINED_REVISIONS, readWolframTorusRecord, type TorusInvestigation, type WolframTorusRecord,
} from "../journeys/runWolframTorus";
import { createTorusSource, torusExpressions, TORUS_PARAMETER_DOMAIN } from "../journeys/scientificComputationTorus";

const algorithm = "wolfram-ring-torus";
const algorithmVersion = "1";
const torusSourceKey = "math3d.torus-investigation";

function projectSurfaceSource(input: WolframTorusInput): SurfaceDocumentSource {
  const { uMin, uMax, vMin, vMax } = TORUS_PARAMETER_DOMAIN;
  return {
    representation: "parametric",
    domain: { kind: "parameter", u: { min: uMin, max: uMax, label: "u", periodic: true },
      v: { min: vMin, max: vMax, label: "v", periodic: true } },
    units: { length: "model-unit" },
    orientation: { sign: 1 },
    definition: { familyId: "custom", expressions: torusExpressions(input) },
    parameters: { [torusSourceKey]: input },
    branchPolicy: null,
  };
}

function snapshotSurface(token: string, input: WolframTorusInput, revision: number) {
  const source = projectSurfaceSource(input);
  const id = createStableDocumentId("surface", { torusProject: token, revision });
  return createSurfaceDocument({
    source, identity: createDocumentIdentity(id, source, revision),
    metadata: { title: `Torus R = ${input.major}, r = ${input.minor} · source revision ${revision}`, legacySurfaceId: "custom" },
  });
}

function documentGeneration(document: SurfaceDocument) {
  const { id, revision, structuralHash } = document.identity;
  return { documentId: id, revision, generation: revision, structuralHash };
}

function snapshotResult(document: SurfaceDocument, record: WolframTorusRecord): AnalysisResultEnvelope {
  const { version, input, formulas, checks, measurements, samples } = record.result;
  return createAnalysisResultEnvelope({
    resultId: record.runId, status: "exact",
    provenance: {
      source: documentGeneration(document),
      operation: { type: WOLFRAM_TORUS_OPERATION, algorithm, algorithmVersion, parameters: { ...input } },
      engine: { name: "Wolfram", version }, elapsedMs: record.durationMs,
      numericContext: { tolerance: { absolute: WOLFRAM_TORUS_TOLERANCE } },
    },
    summary: { completedAt: record.completedAt, formulas, checks, measurements,
      ringValues: samples.gaussian.map((gaussian, ring) => ({ gaussian, mean: samples.mean[ring] })) },
    warnings: [], diagnostics: [], artifacts: [],
  });
}

export function createTorusInvestigationProject(investigation: TorusInvestigation, token: string) {
  const current = snapshotSurface(token, investigation.source.input, investigation.source.identity.revision);
  const documents = new Map([[current.identity.revision, current]]);
  const results: AnalysisResultEnvelope[] = [];
  const savedRevisions = new Set<number>();
  for (const candidate of investigation.records) {
    const record = readWolframTorusRecord(candidate);
    if (!record || savedRevisions.has(record.source.revision) || record.source.revision > current.identity.revision ||
        (record.source.revision === current.identity.revision &&
        !matchesScientificSourceGeneration(record.source, investigation.source.identity))) continue;
    if (results.length >= MAX_TORUS_RETAINED_REVISIONS) break;
    const source = documents.get(record.source.revision) ?? snapshotSurface(token, record.result.input, record.source.revision);
    documents.set(source.identity.revision, source);
    results.push(snapshotResult(source, record));
    savedRevisions.add(source.identity.revision);
  }

  const workspace = createMixedWorkspaceDocument({
    entries: [...documents.values()].map(document => ({ module: "surface", checkpoint: document,
      expected: document.identity, replay: null })),
    activeDocumentIds: [current.identity.id], results, artifacts: [], relations: [], committedSelection: null, constructions: [],
  });
  const { major, minor } = investigation.source.input;
  return createMath3DProject(workspace, { stableKey: { torusInvestigation: token }, title: `Torus curvature · R = ${major}, r = ${minor}` });
}

function readSurfaceInput(document: SurfaceDocument): WolframTorusInput | null {
  const input = document.source.parameters[torusSourceKey];
  return isWolframTorusInput(input) &&
    canonicalJsonStringify(document.source) === canonicalJsonStringify(projectSurfaceSource(input)) ? input : null;
}

export function readTorusInvestigationProject(workspace: MixedWorkspaceDocument, documentId: string): TorusInvestigation | null {
  const documents = new Map<string, SurfaceDocument>(workspace.entries.flatMap(entry =>
    entry.checkpoint.format === "math3d.surface-document" && entry.replay === null ?
      [[entry.expected.id, entry.checkpoint] as const] : []));
  const document = documents.get(documentId);
  const input = document && readSurfaceInput(document);
  if (!document || !input) return null;

  const source = createTorusSource(input, document.identity.revision);
  const records = new Map<number, WolframTorusRecord>();
  for (const envelope of workspace.results) {
    const provenance = envelope.provenance;
    const owner = documents.get(provenance.source.documentId);
    if (!owner || envelope.status !== "exact" || provenance.operation.type !== WOLFRAM_TORUS_OPERATION ||
        provenance.operation.algorithm !== algorithm || provenance.operation.algorithmVersion !== algorithmVersion ||
        provenance.engine.name !== "Wolfram" || provenance.numericContext?.tolerance?.absolute !== WOLFRAM_TORUS_TOLERANCE ||
        !matchesScientificSourceGeneration(provenance.source, documentGeneration(owner)) ||
        owner.identity.revision > document.identity.revision ||
        (owner.identity.revision === document.identity.revision && owner.identity.id !== documentId)) continue;

    const ownerInput = readSurfaceInput(owner);
    const { completedAt, formulas, checks, measurements, ringValues } = envelope.summary;
    if (!ownerInput || canonicalJsonStringify(provenance.operation.parameters) !== canonicalJsonStringify(ownerInput) ||
        !Array.isArray(ringValues) || ringValues.length !== ownerInput.sampleCount) continue;
    const ringRecords = ringValues.map(value => value && typeof value === "object" ? value as Record<string, unknown> : null);
    const record = readWolframTorusRecord({
      schemaVersion: 1, runId: envelope.resultId, completedAt, durationMs: provenance.elapsedMs,
      source: createTorusSource(ownerInput, owner.identity.revision).identity,
      result: { schemaVersion: 2, operation: WOLFRAM_TORUS_OPERATION, provider: "wolfram", version: provenance.engine.version,
        input: ownerInput, formulas, checks, measurements,
        samples: { gaussian: ringRecords.map(row => row?.gaussian), mean: ringRecords.map(row => row?.mean) } },
    });
    if (record && !records.has(owner.identity.revision)) records.set(owner.identity.revision, record);
  }
  return { source, records: [...records.values()].sort((a, b) => b.source.revision - a.source.revision).slice(0, MAX_TORUS_RETAINED_REVISIONS) };
}
