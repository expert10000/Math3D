import {
  validateGraph2DFunctionDraft,
  structuralHash,
  type Graph2DDocument,
  type ScientificSourceGeneration,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import { graphValue } from "../kernel/graphValue";
import { graphIntent, type GraphOperation } from "../kernel/graphIntent";
import {
  isCurrent,
  type GraphRow,
  type GraphReport,
} from "../kernel/graphExecution";

export function graphGeneration(
  doc: Graph2DDocument,
): ScientificSourceGeneration {
  const { id, revision, structuralHash } = doc.identity;
  return { documentId: id, revision, structuralHash, generation: revision + 1 };
}

export function checkedGraphResult(
  report: GraphReport,
  row: GraphRow,
  current: ScientificSourceGeneration,
) {
  if (!isCurrent(report.source, current))
    throw Error("Source changed. Recompute before adding a snapshot.");
  if (
    !report.rows.includes(row) ||
    !row.result ||
    row.check.status !== "proven" ||
    !row.jobId
  )
    throw Error("Verified result required.");
  const intent = graphIntent(
    report.intent.input.source,
    report.intent.request.method as GraphOperation,
  );
  if (structuralHash(intent) !== structuralHash(report.intent))
    throw Error("Graph request changed.");
  const result = graphValue(intent, row.raw);
  if (result.evidence.outputHash !== row.result.evidence.outputHash)
    throw Error("Output changed.");
  const origin = {
    ...intent.input.draft.labOrigin!,
    calculation: intent.calculation,
    jobId: row.jobId,
    backend: row.provider,
    version: row.version,
    imported: !!row.imported,
    sourceGeneration: current,
    outputHash: result.evidence.outputHash,
  };
  return { intent, result, origin };
}
export function projectFunction(
  report: GraphReport,
  row: GraphRow,
  current: ScientificSourceGeneration,
): Graph2DAuthoringAction {
  const { intent, result, origin } = checkedGraphResult(report, row, current);
  const label = {
    differentiate: "Derivative",
    integrate: "Primitive",
    factor: "Product",
  }[intent.request.method as GraphOperation];
  const draft = {
    ...intent.input.draft,
    labOrigin: origin,
    label: label + " · " + row.provider,
    expression: result.expression,
  };
  const errors = validateGraph2DFunctionDraft(draft);
  if (errors.length) throw Error(errors.join(" "));
  return { type: "create", draft };
}
