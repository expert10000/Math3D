import { MATH3D_PLATFORM_DISCOVERY, validateDiscoveryJsonValue,
  type ScientificOperationDescriptor } from "./platformDiscovery";
import { inspectScientificResult } from "./scientificOperationProducts";
import type { ScientificResult } from "./scientificCapabilityRegistry";
import type { ScientificWorkflowRun, ScientificWorkflowStep } from "./scientificWorkflow";

export type ScientificWorkflowDocument = Readonly<{
  schemaVersion: 1;
  id: string;
  title: string;
  savedAt: string;
  steps: readonly ScientificWorkflowStep[];
}>;

export type ScientificWorkflowStoredRun = Readonly<{
  schemaVersion: 1;
  id: string;
  title: string;
  savedAt: string;
  steps: readonly Readonly<{
    id: string;
    operationId: string;
    input: unknown;
    parameters: unknown;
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
}): ScientificWorkflowDocument {
  const title = args.title.trim();
  if (!safeId(args.id) || !title || title.length > 100 || !Number.isFinite(Date.parse(args.savedAt)) ||
      args.steps.length < 1 || args.steps.length > 32 ||
      new Set(args.steps.map(step => step.id)).size !== args.steps.length)
    throw new TypeError("Workflow document needs a title and 1 to 32 unique steps.");
  for (const step of args.steps) {
    if (!safeId(step.id)) throw new TypeError(`Invalid workflow step ID: ${step.id}`);
    operationFor(step.operationId);
    if (JSON.stringify({ input: step.input, parameters: step.parameters }).length > 500_000)
      throw new RangeError("Workflow step is too large to save.");
  }
  return { schemaVersion: 1, id: args.id, title, savedAt: args.savedAt,
    steps: JSON.parse(JSON.stringify(args.steps)) as ScientificWorkflowStep[] };
}

/** A saved run names its actual workflow input, not an unverified workspace object. */
export function createScientificWorkflowStoredRun(args: {
  id: string; title: string; savedAt: string;
  steps: readonly ScientificWorkflowStep[]; run: ScientificWorkflowRun;
}): ScientificWorkflowStoredRun {
  const document = createScientificWorkflowDocument(args);
  if (args.run.steps.length !== document.steps.length) throw new TypeError("Incomplete workflow run.");
  const steps = document.steps.map((step, at) => {
    const completed = args.run.steps[at];
    const descriptor = operationFor(step.operationId);
    if (completed.id !== step.id || completed.operationId !== step.operationId ||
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
      parameters: step.parameters, output: completed.output, result };
  });
  const stored = { schemaVersion: 1 as const, id: args.id, title: document.title,
    savedAt: args.savedAt, steps };
  if (JSON.stringify(stored).length > 1_000_000)
    throw new RangeError("Workflow result is too large to save; reduce the output size.");
  return stored;
}
