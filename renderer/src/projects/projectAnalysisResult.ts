import { createDocumentRelation, createMixedWorkspaceDocument, type AnalysisResultEnvelope, type MixedWorkspaceDocument } from "@math3d/core";

export const appendProjectAnalysisResult = (workspace: MixedWorkspaceDocument, result: AnalysisResultEnvelope): MixedWorkspaceDocument => {
  if (workspace.results.some(previous => previous.resultId === result.resultId)) return workspace;
  const relation = createDocumentRelation({
    kind: "analysis-of", sources: [result.provenance.source], sourceOrder: "ordered",
    target: { type: "result", resultId: result.resultId, resultType: result.provenance.operation.type },
    operation: result.provenance.operation.type, parameters: result.provenance.operation.parameters,
  });
  return createMixedWorkspaceDocument({ ...workspace, results: [...workspace.results, result], relations: [...workspace.relations, relation] });
};
