import { matchesScientificSourceGeneration, viewerSourceFromDocument, type Math3DProject } from "@math3d/core";
import { createInMemoryDependencyGraph } from "@math3d/kernel";
import { projectAnalysisRefreshOptions, projectDependencyRefreshOptions,
  recomputeProjectAnalysis, refreshProjectDependency } from "./projectDependencyRefresh";

export function planAffectedProjectRefresh(project: Math3DProject, documentId: string) {
  const entries = project.workspace.entries;
  const source = entries.find(entry => entry.expected.id === documentId);
  if (!source) throw Error("The selected source document is unavailable.");
  const generations = new Map<string, ReturnType<typeof viewerSourceFromDocument>>(
    entries.map(entry => [entry.expected.id, viewerSourceFromDocument(entry.checkpoint)]));
  const graph = createInMemoryDependencyGraph({
    resolveSource: id => generations.get(id) ?? null,
    relations: project.workspace.relations,
    invalidationStrategy: "dependency-local",
  });
  const generation = viewerSourceFromDocument(source.checkpoint);
  const affected = graph.invalidateDocumentSource(generation);
  const readyRelations = new Set(projectDependencyRefreshOptions(project)
    .filter(option => option.canRefresh).map(option => option.relationId));
  const affectedResults = new Set(affected.affectedResultIds);
  const outdated = project.workspace.results.filter(result => result.provenance.source.documentId === documentId &&
    !matchesScientificSourceGeneration(result.provenance.source, generation));
  for (const result of outdated) affectedResults.add(result.resultId);
  const readyResults = projectAnalysisRefreshOptions(project)
    .filter(option => option.canRecompute && affectedResults.has(option.resultId)).map(option => option.resultId);
  const relations = affected.topologicalRelationOrder.filter(id => readyRelations.has(id));
  const affectedRelationIds = new Set(affected.affectedRelationIds);
  const affectedDocumentRelations = project.workspace.relations.filter(relation =>
    relation.target.type === "document" && affectedRelationIds.has(relation.relationId));
  return {
    relationIds: relations,
    resultIds: readyResults,
    affectedDocuments: [...new Set(affected.affectedDocumentGenerations.map(item => item.documentId))],
    withheld: affectedDocumentRelations.length - relations.length + affectedResults.size - readyResults.length,
  };
}

/** Stage copies and fresh analyses as a single transaction. No source entry is replaced. */
export function recomputeAffectedProject(project: Math3DProject, documentId: string) {
  const plan = planAffectedProjectRefresh(project, documentId);
  let staged = project;
  for (const relationId of plan.relationIds) staged = refreshProjectDependency(staged, relationId);
  for (const resultId of plan.resultIds) staged = recomputeProjectAnalysis(staged, resultId);
  return { project: staged, documents: plan.relationIds.length, analyses: plan.resultIds.length, withheld: plan.withheld };
}
