import { createScientificWorkflowDocument, createScientificWorkflowStoredRun,
  resolveScientificWorkflowValue,
  type ScientificWorkflowDocument, type ScientificWorkflowStoredRun } from "@math3d/core";

const DOCUMENTS_KEY = "math3d.scientificWorkflowDocuments.v1";
const RUNS_KEY = "math3d.scientificWorkflowRuns.v2";
const LEGACY_RUNS_KEY = "math3d.scientificWorkflowRuns.v1";

function readArray(key: string): unknown[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const value = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export function loadScientificWorkflowDocuments(): ScientificWorkflowDocument[] {
  return readArray(DOCUMENTS_KEY).flatMap(item => {
    try {
      const data = item as ScientificWorkflowDocument;
      if (data.schemaVersion !== 1) return [];
      return [createScientificWorkflowDocument(data)];
    } catch { return []; }
  });
}

export function saveScientificWorkflowDocument(document: ScientificWorkflowDocument): ScientificWorkflowDocument[] {
  const checked = createScientificWorkflowDocument(document);
  const next = [checked, ...loadScientificWorkflowDocuments().filter(item => item.id !== checked.id)].slice(0, 30);
  localStorage.setItem(DOCUMENTS_KEY, JSON.stringify(next));
  return next;
}

export function deleteScientificWorkflowDocument(id: string): ScientificWorkflowDocument[] {
  const next = loadScientificWorkflowDocuments().filter(item => item.id !== id);
  localStorage.setItem(DOCUMENTS_KEY, JSON.stringify(next));
  return next;
}

export function loadScientificWorkflowRuns(): ScientificWorkflowStoredRun[] {
  const records = [...readArray(RUNS_KEY), ...readArray(LEGACY_RUNS_KEY)].flatMap(item => {
    try {
      const data = item as Omit<ScientificWorkflowStoredRun, "schemaVersion"> &
        { schemaVersion: 1 | 2 };
      if (data.schemaVersion !== 1 && data.schemaVersion !== 2) return [];
      const outputs = new Map(data.steps.map(step => [step.id, step.output]));
      return [createScientificWorkflowStoredRun({ ...data,
        steps: data.steps.map(step => ({ id: step.id, operationId: step.operationId,
          input: step.input, parameters: step.parameters,
          sourceReference: data.schemaVersion === 2 ? step.sourceReference : undefined })),
        run: { steps: data.steps.map(step => ({ id: step.id, operationId: step.operationId,
          resolvedInput: data.schemaVersion === 2 ? step.resolvedInput :
            resolveScientificWorkflowValue(step.input, outputs),
          resolvedParameters: data.schemaVersion === 2 ? step.resolvedParameters :
            resolveScientificWorkflowValue(step.parameters, outputs),
          operationVersion: data.schemaVersion === 2 ? step.operationVersion : undefined,
          implementationId: data.schemaVersion === 2 ? step.implementationId : undefined,
          sourceReference: data.schemaVersion === 2 ? step.sourceReference : undefined,
          output: step.output })) },
      })];
    } catch { return []; }
  });
  return records.filter((record, at) => records.findIndex(item => item.id === record.id) === at)
    .slice(0, 20);
}

export function saveScientificWorkflowRun(run: ScientificWorkflowStoredRun): ScientificWorkflowStoredRun[] {
  const next = [run, ...loadScientificWorkflowRuns().filter(item => item.id !== run.id)].slice(0, 20);
  localStorage.setItem(RUNS_KEY, JSON.stringify(next));
  return next;
}
