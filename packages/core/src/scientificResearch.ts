import { createScientificWorkflowDocument, type ScientificWorkflowDocument,
  type ScientificWorkflowStoredRun } from "./scientificWorkflowRecords";
import { planScientificWorkflowGraph, type ScientificWorkflowStep } from "./scientificWorkflow";
import { structuralHash } from "./documentIdentity";

const localId = (value: string) => /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(value);
const named = (value: string) => value.trim().length > 0 && value.length <= 160;
const projectId = (value: string) => /^math3d:project:[^\s]{1,240}$/.test(value);

export type ScientificJourneyStage = Readonly<{
  id: string;
  title: string;
  kind: "manual" | "approval" | "workflow";
  instructions: string;
  workflowId?: string;
}>;

/** A Journey can mix interactive research with explicitly executable workflow stages. */
export type ScientificJourneyDocument = Readonly<{
  schemaVersion: 1;
  id: string;
  projectId: string;
  title: string;
  objective: string;
  stages: readonly ScientificJourneyStage[];
}>;

export function createScientificJourneyDocument(value: ScientificJourneyDocument,
  workflows: readonly ScientificWorkflowDocument[] = []): ScientificJourneyDocument {
  if (value.schemaVersion !== 1 || !localId(value.id) || !projectId(value.projectId) ||
      !named(value.title) || !named(value.objective) || value.stages.length < 1 ||
      value.stages.length > 32 || new Set(value.stages.map(stage => stage.id)).size !== value.stages.length)
    throw new TypeError("Invalid scientific Journey.");
  for (const stage of value.stages) {
    if (!localId(stage.id) || !named(stage.title) || !stage.instructions.trim() ||
        stage.instructions.length > 2000 || !["manual", "approval", "workflow"].includes(stage.kind) ||
        (stage.kind === "workflow") !== (stage.workflowId !== undefined))
      throw new TypeError(`Invalid Journey stage: ${stage.id}.`);
    if (stage.workflowId && (!localId(stage.workflowId) || !workflows.some(workflow =>
      workflow.id === stage.workflowId && workflow.projectId === value.projectId &&
      workflow.journeyId === value.id)))
      throw new TypeError(`Journey workflow is not saved in this Project: ${stage.workflowId}.`);
  }
  return structuredClone(value);
}

export type ScientificSubflowDocument = Readonly<{
  schemaVersion: 1;
  id: string;
  title: string;
  steps: readonly ScientificWorkflowStep[];
}>;

/** A reusable operation group is inserted as namespaced nodes; dependencies stay explicit. */
export function createScientificSubflowDocument(value: ScientificSubflowDocument): ScientificSubflowDocument {
  if (value.schemaVersion !== 1 || !localId(value.id) || !named(value.title))
    throw new TypeError("Invalid scientific subflow.");
  const checked = createScientificWorkflowDocument({ id: value.id, title: value.title,
    savedAt: "2000-01-01T00:00:00.000Z", steps: value.steps });
  if (checked.steps.some(step => step.sourceReference))
    throw new TypeError("Clear captured workspace sources before saving a reusable subflow.");
  const ids = new Set(checked.steps.map(step => step.id));
  const graph = planScientificWorkflowGraph(checked.steps);
  if (graph.edges.some(edge => !ids.has(edge.from))) throw new TypeError("Subflow has an external dependency.");
  return { ...value, steps: checked.steps };
}

export function instantiateScientificSubflow(subflow: ScientificSubflowDocument, prefix: string,
  existingIds: readonly string[] = []): ScientificWorkflowStep[] {
  const checked = createScientificSubflowDocument(subflow);
  if (!localId(prefix)) throw new TypeError("Invalid subflow instance ID.");
  const mapped = new Map(checked.steps.map(step => [step.id, `${prefix}_${step.id}`]));
  if ([...mapped.values()].some(id => !localId(id) || existingIds.includes(id)))
    throw new TypeError("Subflow node ID conflicts with the workflow.");
  const remap = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(remap);
    if (!value || typeof value !== "object") return value;
    const object = value as Record<string, unknown>;
    if (typeof object.$from === "string") return { ...object, $from: mapped.get(object.$from) ?? object.$from };
    return Object.fromEntries(Object.entries(object).map(([key, item]) => [key, remap(item)]));
  };
  return checked.steps.map(step => ({ ...step, id: mapped.get(step.id)!,
    input: remap(step.input), parameters: remap(step.parameters), groupId: checked.title }));
}

/** One immutable configuration of a saved workflow; runs refer back to this snapshot. */
export type ScientificExperiment = Readonly<{
  schemaVersion: 1;
  id: string;
  workflowId: string;
  projectId?: string;
  journeyId?: string;
  title: string;
  savedAt: string;
  steps: readonly ScientificWorkflowStep[];
}>;

export function createScientificExperiment(value: ScientificExperiment,
  workflow: ScientificWorkflowDocument): ScientificExperiment {
  if (value.schemaVersion !== 1 || !localId(value.id) || value.workflowId !== workflow.id ||
      value.projectId !== workflow.projectId || value.journeyId !== workflow.journeyId ||
      !named(value.title) || !Number.isFinite(Date.parse(value.savedAt)) ||
      value.steps.length !== workflow.steps.length || !workflow.steps.every(step =>
        value.steps.some(candidate => candidate.id === step.id && candidate.operationId === step.operationId)))
    throw new TypeError("Experiment does not match its saved workflow.");
  createScientificWorkflowDocument({ ...workflow, steps: value.steps });
  return structuredClone(value);
}

export type ScientificRunEvidence = Readonly<{
  schemaVersion: 1;
  runId: string;
  experimentId: string;
  projectId?: string;
  journeyId?: string;
  provenance: readonly Readonly<{ stepId: string; operationId: string;
    operationVersion?: string; implementationId?: string; sourceReference?: string }>[];
  validation: readonly Readonly<{ id: string; status: "passed" | "failed" | "unavailable";
    detail: string }>[];
  errors: readonly string[];
  conclusions: readonly string[];
}>;

export function createScientificRunEvidence(run: ScientificWorkflowStoredRun,
  experiment: ScientificExperiment, observations: { validation?: ScientificRunEvidence["validation"];
    errors?: readonly string[]; conclusions?: readonly string[] } = {}): ScientificRunEvidence {
  if (run.experimentId !== experiment.id || run.workflowId !== experiment.workflowId ||
      run.projectId !== experiment.projectId || run.journeyId !== experiment.journeyId)
    throw new TypeError("Run does not belong to this experiment.");
  const validation = observations.validation ?? [];
  const errors = observations.errors ?? [];
  const conclusions = observations.conclusions ?? [];
  if (validation.some(check => !localId(check.id) || !check.detail.trim() ||
      !["passed", "failed", "unavailable"].includes(check.status)) ||
      [...errors, ...conclusions].some(text => !text.trim() || text.length > 2000))
    throw new TypeError("Invalid scientific evidence.");
  return { schemaVersion: 1, runId: run.id, experimentId: experiment.id,
    ...(run.projectId ? { projectId: run.projectId } : {}),
    ...(run.journeyId ? { journeyId: run.journeyId } : {}),
    provenance: run.steps.map(step => ({ stepId: step.id, operationId: step.operationId,
      operationVersion: step.operationVersion, implementationId: step.implementationId,
      sourceReference: step.sourceReference })), validation: structuredClone(validation),
    errors: [...errors], conclusions: [...conclusions] };
}

export function catenoidScientificJourney(project: string): ScientificJourneyDocument {
  return createScientificJourneyDocument({ schemaVersion: 1,
    id: `journey_catenoid_${structuralHash(project).slice(-16)}`,
    projectId: project, title: "Catenoid evidence journey",
    objective: "Examine catenoid curvature and compare a sampled ridge with a retained Mesh.",
    stages: [
      { id: "study", title: "Study", kind: "manual",
        instructions: "Open the saved Study and inspect its exact Surface and Mesh sources." },
      { id: "curvature", title: "Curvature", kind: "manual",
        instructions: "Open the saved Surface and compute its curvature in Surface Analysis." },
      { id: "comparison", title: "Comparison", kind: "manual",
        instructions: "Select a ridge and Mesh, inspect the comparison, and publish checked evidence." },
      { id: "workbook", title: "Workbook", kind: "manual",
        instructions: "Interpret the Workbook, then save the Project." },
    ] });
}
