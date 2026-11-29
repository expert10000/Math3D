import { createScientificWorkflowDocument, createScientificWorkflowStoredRun,
  createScientificExperiment, createScientificRunEvidence, createScientificSubflowDocument,
  createScientificJourneyDocument,
  resolveScientificWorkflowValue,
  type ScientificWorkflowDocument, type ScientificWorkflowStoredRun,
  type ScientificExperiment, type ScientificRunEvidence,
  type ScientificSubflowDocument, type ScientificJourneyDocument } from "@math3d/core";

const DOCUMENTS_KEY = "math3d.scientificWorkflowDocuments.v1";
const RUNS_KEY = "math3d.scientificWorkflowRuns.v2";
const LEGACY_RUNS_KEY = "math3d.scientificWorkflowRuns.v1";
const EXPERIMENTS_KEY = "math3d.scientificExperiments.v1";
const EVIDENCE_KEY = "math3d.scientificRunEvidence.v1";
const SUBFLOWS_KEY = "math3d.scientificSubflows.v1";
const JOURNEYS_KEY = "math3d.scientificJourneys.v1";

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
  const existing = loadScientificWorkflowDocuments();
  const previous = existing.find(item => item.id === checked.id);
  if (previous && (previous.projectId !== checked.projectId || previous.journeyId !== checked.journeyId))
    throw new TypeError("A saved workflow cannot change Project or Journey; fork it first.");
  const candidates = [checked, ...existing.filter(item => item.id !== checked.id)];
  const linked = new Set([
    ...loadScientificWorkflowRuns().map(run => run.workflowId).filter((id): id is string => !!id),
    ...loadScientificExperiments().map(experiment => experiment.workflowId),
    ...loadScientificJourneys().flatMap(journey => journey.stages.map(stage => stage.workflowId))
      .filter((id): id is string => !!id),
  ]);
  if (candidates.slice(30).some(item => linked.has(item.id)))
    throw new TypeError("Workflow storage limit reached; linked research cannot be discarded automatically.");
  const next = candidates.slice(0, 30);
  localStorage.setItem(DOCUMENTS_KEY, JSON.stringify(next));
  return next;
}

export function deleteScientificWorkflowDocument(id: string): ScientificWorkflowDocument[] {
  if (loadScientificWorkflowRuns().some(run => run.workflowId === id) ||
      loadScientificJourneys().some(journey => journey.stages.some(stage => stage.workflowId === id)))
    throw new TypeError("This workflow has saved research links or runs and cannot be deleted.");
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
  const candidates = [run, ...loadScientificWorkflowRuns().filter(item => item.id !== run.id)];
  const evidenceIds = new Set(readArray(EVIDENCE_KEY).map(item =>
    (item as { runId?: string }).runId).filter((id): id is string => !!id));
  if (candidates.slice(20).some(item => evidenceIds.has(item.id)))
    throw new TypeError("Run storage limit reached; retained evidence cannot be discarded automatically.");
  const next = candidates.slice(0, 20);
  localStorage.setItem(RUNS_KEY, JSON.stringify(next));
  return next;
}

export function loadScientificExperiments(): ScientificExperiment[] {
  const workflows = loadScientificWorkflowDocuments();
  return readArray(EXPERIMENTS_KEY).flatMap(item => {
    try {
      const value = item as ScientificExperiment;
      const workflow = workflows.find(entry => entry.id === value.workflowId);
      return workflow ? [createScientificExperiment(value, workflow)] : [];
    } catch { return []; }
  });
}

export function saveScientificExperiment(value: ScientificExperiment): ScientificExperiment[] {
  const workflow = loadScientificWorkflowDocuments().find(item => item.id === value.workflowId);
  if (!workflow) throw new TypeError("Save the workflow before its experiment.");
  const checked = createScientificExperiment(value, workflow);
  const candidates = [checked, ...loadScientificExperiments().filter(item => item.id !== checked.id)];
  const linked = new Set(loadScientificWorkflowRuns().map(run => run.experimentId));
  if (candidates.slice(30).some(item => linked.has(item.id)))
    throw new TypeError("Experiment storage limit reached; linked runs cannot be discarded automatically.");
  const next = candidates.slice(0, 30);
  localStorage.setItem(EXPERIMENTS_KEY, JSON.stringify(next));
  return next;
}

export function loadScientificRunEvidence(): ScientificRunEvidence[] {
  const experiments = loadScientificExperiments();
  const runs = loadScientificWorkflowRuns();
  return readArray(EVIDENCE_KEY).flatMap(item => {
    try {
      const value = item as ScientificRunEvidence;
      const run = runs.find(entry => entry.id === value.runId);
      const experiment = experiments.find(entry => entry.id === value.experimentId);
      return run && experiment ? [createScientificRunEvidence(run, experiment, value)] : [];
    } catch { return []; }
  });
}

export function saveScientificRunEvidence(value: ScientificRunEvidence): ScientificRunEvidence[] {
  const run = loadScientificWorkflowRuns().find(item => item.id === value.runId);
  const experiment = loadScientificExperiments().find(item => item.id === value.experimentId);
  if (!run || !experiment) throw new TypeError("Save the run and experiment before evidence.");
  const checked = createScientificRunEvidence(run, experiment, value);
  const candidates = [checked, ...loadScientificRunEvidence().filter(item => item.runId !== checked.runId)];
  if (candidates.length > 20)
    throw new TypeError("Evidence storage limit reached; older evidence was retained.");
  const next = candidates;
  localStorage.setItem(EVIDENCE_KEY, JSON.stringify(next));
  return next;
}

export function loadScientificSubflows(): ScientificSubflowDocument[] {
  return readArray(SUBFLOWS_KEY).flatMap(item => {
    try { return [createScientificSubflowDocument(item as ScientificSubflowDocument)]; }
    catch { return []; }
  });
}

export function saveScientificSubflow(value: ScientificSubflowDocument): ScientificSubflowDocument[] {
  const checked = createScientificSubflowDocument(value);
  const next = [checked, ...loadScientificSubflows().filter(item => item.id !== checked.id)].slice(0, 30);
  localStorage.setItem(SUBFLOWS_KEY, JSON.stringify(next));
  return next;
}

export function loadScientificJourneys(): ScientificJourneyDocument[] {
  const workflows = loadScientificWorkflowDocuments();
  return readArray(JOURNEYS_KEY).flatMap(item => {
    try { return [createScientificJourneyDocument(item as ScientificJourneyDocument, workflows)]; }
    catch { return []; }
  });
}

export function saveScientificJourney(value: ScientificJourneyDocument): ScientificJourneyDocument[] {
  const checked = createScientificJourneyDocument(value, loadScientificWorkflowDocuments());
  const candidates = [checked, ...loadScientificJourneys().filter(item => item.id !== checked.id)];
  if (candidates.slice(30).some(item => item.stages.some(stage => stage.workflowId)))
    throw new TypeError("Journey storage limit reached; linked workflows cannot be discarded automatically.");
  const next = candidates.slice(0, 30);
  localStorage.setItem(JOURNEYS_KEY, JSON.stringify(next));
  return next;
}
