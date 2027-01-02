import { canonicalJsonStringify, createProjectStudyFromDocuments, duplicateProjectDocument, isAnalysisResultCurrent,
  setProjectDocumentMetadata, viewerSourceFromDocument, type AnalysisResultEnvelope, type Math3DProject,
  type StudyRecordV1 } from "@math3d/core";
import { verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";

export function forkProjectExperiment(project: Math3DProject, documentId: string, name: string, token: string) {
  const title = name.trim();
  if (!title || title.length > 120) throw Error("Use a variant name of at most 120 characters.");
  const previous = project.workspace.entries;
  const next = duplicateProjectDocument(project, documentId, token, verifyMixedWorkspaceReplay(project.workspace));
  const variant = next.workspace.entries.find(entry => !previous.some(before => before.expected.id === entry.expected.id));
  if (!variant) throw Error("The new experiment source was not created.");
  const renamed = setProjectDocumentMetadata(next, variant.expected.id, { title, archived: false });
  return createProjectStudyFromDocuments(renamed, { experimentVariant: variant.expected.id }, `${title} comparison`,
    [documentId, variant.expected.id]);
}

function scalarResult(result: AnalysisResultEnvelope) {
  if (result.status !== "numerical" && result.status !== "exact") return null;
  const { value, unit } = result.summary;
  return typeof value === "number" && Number.isFinite(value) && typeof unit === "string" && unit.length
    ? { value, unit }
    : null;
}

export function projectExperimentPair(project: Math3DProject, study: StudyRecordV1): readonly [string, string] | null {
  if (study.members.length !== 2) return null;
  const [original, variant] = study.members.map(member => member.documentId);
  return project.workspace.relations.some(relation => relation.kind === "snapshot-of" &&
    relation.target.type === "document" && relation.target.generation.documentId === variant &&
    relation.sources.some(source => source.documentId === original)) ? [original!, variant!] : null;
}

/** Comparable published scalars must have current source generations, equal input settings and explicit units. */
export function experimentScalarDifferences(project: Math3DProject, study: StudyRecordV1) {
  const pair = projectExperimentPair(project, study);
  if (!pair) return [];
  const [original, variant] = pair;
  const read = (documentId: string) => {
    const entry = project.workspace.entries.find(item => item.expected.id === documentId);
    const member = study.members.find(item => item.documentId === documentId);
    if (!entry || !member || canonicalJsonStringify(entry.expected) !== canonicalJsonStringify(member.expected)) return [];
    const source = viewerSourceFromDocument(entry.checkpoint);
    return project.workspace.results.filter(result => isAnalysisResultCurrent(result, source));
  };
  const byOperation = new Map<string, AnalysisResultEnvelope[]>();
  const operationKey = (result: AnalysisResultEnvelope) => canonicalJsonStringify(result.provenance.operation);
  for (const result of read(variant)) {
    const key = operationKey(result);
    byOperation.set(key, [...(byOperation.get(key) ?? []), result]);
  }
  return read(original).flatMap(before => {
    const options = byOperation.get(operationKey(before));
    const a = scalarResult(before), after = options?.length === 1 ? options[0] : undefined;
    const b = after && scalarResult(after);
    if (!a || !b || a.unit !== b.unit || !Number.isFinite(b.value - a.value)) return [];
    return [{ operation: before.provenance.operation.type, beforeId: before.resultId, afterId: after!.resultId,
      before: a.value, after: b.value, difference: b.value - a.value, unit: a.unit }];
  });
}
