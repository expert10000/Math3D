import { MATH3D_PLATFORM_DISCOVERY, validateDiscoveryJsonValue,
  type ScientificOperationDescriptor } from "./platformDiscovery";
import { inspectScientificResult } from "./scientificOperationProducts";
import type { ScientificResult } from "./scientificCapabilityRegistry";
import { planScientificWorkflowGraph, resolveScientificWorkflowValue,
  type ScientificWorkflowRun, type ScientificWorkflowStep } from "./scientificWorkflow";

export type ScientificWorkflowDocument = Readonly<{
  schemaVersion: 1;
  id: string;
  title: string;
  savedAt: string;
  /** Optional owner; legacy standalone workflows remain valid. */
  projectId?: string;
  journeyId?: string;
  steps: readonly ScientificWorkflowStep[];
}>;

export type ScientificWorkflowStoredRun = Readonly<{
  schemaVersion: 2;
  id: string;
  title: string;
  savedAt: string;
  workflowId?: string;
  experimentId?: string;
  projectId?: string;
  journeyId?: string;
  steps: readonly Readonly<{
    id: string;
    operationId: string;
    input: unknown;
    parameters: unknown;
    resolvedInput: unknown;
    resolvedParameters: unknown;
    sourceReference?: string;
    operationVersion?: string;
    implementationId?: string;
    output: unknown;
    result: ScientificResult;
  }>[];
}>;

const operationFor = (id: string): ScientificOperationDescriptor => {
  const entry = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", id) as
    ScientificOperationDescriptor | undefined;
  if (!entry || entry.kind !== "scientific-operations" || entry.schemaCompleteness !== "complete")
    throw new TypeError(`No complete scientific operation: ${id}`);
  return entry;
};

const safeId = (id: string) => /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(id);

export function createScientificWorkflowDocument(args: {
  id: string; title: string; savedAt: string; steps: readonly ScientificWorkflowStep[];
  projectId?: string; journeyId?: string;
}): ScientificWorkflowDocument {
  const title = args.title.trim();
  if (!safeId(args.id) || !title || title.length > 100 || !Number.isFinite(Date.parse(args.savedAt)) ||
      (args.projectId !== undefined && !args.projectId.startsWith("math3d:project:")) ||
      (args.journeyId !== undefined && !safeId(args.journeyId)) ||
      (args.journeyId !== undefined && args.projectId === undefined) ||
      args.steps.length < 1 || args.steps.length > 32 ||
      new Set(args.steps.map(step => step.id)).size !== args.steps.length)
    throw new TypeError("Workflow document needs a title and 1 to 32 unique steps.");
  for (const step of args.steps) {
    if (!safeId(step.id)) throw new TypeError(`Invalid workflow step ID: ${step.id}`);
    if (step.sourceReference !== undefined &&
        (typeof step.sourceReference !== "string" || !step.sourceReference ||
          step.sourceReference.length > 300))
      throw new TypeError(`Invalid source reference for ${step.id}.`);
    if (step.groupId !== undefined && (typeof step.groupId !== "string" ||
        !step.groupId.trim() || step.groupId.length > 64 || /[\u0000-\u001f]/.test(step.groupId)))
      throw new TypeError(`Invalid subflow group for ${step.id}.`);
    operationFor(step.operationId);
    if (JSON.stringify({ input: step.input, parameters: step.parameters }).length > 500_000)
      throw new RangeError("Workflow step is too large to save.");
  }
  planScientificWorkflowGraph(args.steps);
  return { schemaVersion: 1, id: args.id, title, savedAt: args.savedAt,
    ...(args.projectId ? { projectId: args.projectId } : {}),
    ...(args.journeyId ? { journeyId: args.journeyId } : {}),
    steps: JSON.parse(JSON.stringify(args.steps)) as ScientificWorkflowStep[] };
}

/** A saved run names its actual workflow input, not an unverified workspace object. */
export function createScientificWorkflowStoredRun(args: {
  id: string; title: string; savedAt: string;
  steps: readonly ScientificWorkflowStep[]; run: ScientificWorkflowRun;
  workflowId?: string; experimentId?: string; projectId?: string; journeyId?: string;
}): ScientificWorkflowStoredRun {
  const document = createScientificWorkflowDocument({ ...args, id: args.workflowId ?? args.id });
  if (args.experimentId !== undefined && !safeId(args.experimentId))
    throw new TypeError("Invalid experiment ID.");
  if (args.experimentId && !args.workflowId)
    throw new TypeError("An Experiment run requires its Workflow ID.");
  if (args.run.steps.length !== document.steps.length) throw new TypeError("Incomplete workflow run.");
  const completedById = new Map(args.run.steps.map(step => [step.id, step]));
  if (completedById.size !== document.steps.length) throw new TypeError("Duplicate workflow result.");
  const outputs = new Map(args.run.steps.map(step => [step.id, step.output]));
  const steps = document.steps.map(step => {
    const completed = completedById.get(step.id);
    const descriptor = operationFor(step.operationId);
    const expectedInput = resolveScientificWorkflowValue(step.input, outputs);
    const expectedParameters = resolveScientificWorkflowValue(step.parameters, outputs);
    if (!completed || completed.operationId !== step.operationId ||
        JSON.stringify(completed.resolvedInput) !== JSON.stringify(expectedInput) ||
        JSON.stringify(completed.resolvedParameters) !== JSON.stringify(expectedParameters) ||
        !validateDiscoveryJsonValue(descriptor.inputSchema, completed.resolvedInput) ||
        !validateDiscoveryJsonValue(descriptor.parameterSchema, completed.resolvedParameters) ||
        !validateDiscoveryJsonValue(descriptor.outputSchema, completed.output))
      throw new TypeError(`Output does not match ${step.operationId}.`);
    const output = completed.output as Record<string, unknown>;
    const metricPrefix = `metric.${descriptor.id}.`;
    const metrics = (descriptor.references.metrics ?? []).flatMap(metricId => {
      if (!metricId.startsWith(metricPrefix)) return [];
      const value = output[metricId.slice(metricPrefix.length)];
      return typeof value === "number" && Number.isFinite(value)
        ? [{ id: metricId, value, units: null }] : [];
    });
    const result: ScientificResult = {
      executionId: `${args.id}:${step.id}`,
      capabilityIds: descriptor.capabilityIds,
      operationId: descriptor.id,
      sourceReference: `workflow:${args.id}:${step.id}`,
      metrics,
      artifacts: [{ id: "artifact.workflow.output", type: "ScientificOperationOutput",
        reference: `workflow-run:${args.id}:${step.id}`, retained: true }],
    };
    if (!inspectScientificResult(result)) throw new TypeError(`Invalid scientific result: ${step.id}`);
    return { id: step.id, operationId: step.operationId, input: step.input,
      parameters: step.parameters, resolvedInput: completed.resolvedInput,
      resolvedParameters: completed.resolvedParameters, sourceReference: step.sourceReference,
      operationVersion: completed.operationVersion, implementationId: completed.implementationId,
      output: completed.output, result };
  });
  const stored = { schemaVersion: 2 as const, id: args.id, title: document.title,
    savedAt: args.savedAt,
    ...(args.workflowId ? { workflowId: args.workflowId } : {}),
    ...(args.experimentId ? { experimentId: args.experimentId } : {}),
    ...(args.projectId ? { projectId: args.projectId } : {}),
    ...(args.journeyId ? { journeyId: args.journeyId } : {}), steps };
  if (JSON.stringify(stored).length > 1_000_000)
    throw new RangeError("Workflow result is too large to save; reduce the output size.");
  return stored;
}
