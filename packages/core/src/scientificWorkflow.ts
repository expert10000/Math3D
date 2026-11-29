import { resolveScientificOperationAvailability,
  validateDiscoveryJsonValue, type ScientificOperationHost } from "./platformDiscovery";

export type ScientificWorkflowStep = Readonly<{
  id: string;
  operationId: string;
  /** JSON input. {"$from":"step-id","path":"field"} connects a prior output. */
  input: unknown;
  parameters: unknown;
  /** Optional exact workspace identity captured by an explicit input adapter. */
  sourceReference?: string;
}>;

export type ScientificWorkflowBinding = Readonly<{
  implementationId: string;
  execute: (input: unknown, parameters: unknown) => unknown | Promise<unknown>;
}>;

export type ScientificWorkflowRun = Readonly<{
  steps: readonly Readonly<{ id: string; operationId: string; resolvedInput: unknown;
    resolvedParameters: unknown; output: unknown }>[];
}>;

export type ScientificWorkflowGraph = Readonly<{
  steps: readonly ScientificWorkflowStep[];
  levels: Readonly<Record<string, number>>;
  edges: readonly Readonly<{ from: string; to: string }>[];
}>;

const toJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (_key, item) =>
  ArrayBuffer.isView(item) ? Array.from(item as unknown as ArrayLike<number>) : item));

export function resolveScientificWorkflowValue(value: unknown, outputs: ReadonlyMap<string, unknown>): unknown {
  if (Array.isArray(value)) return value.map(item => resolveScientificWorkflowValue(item, outputs));
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if ("$from" in record) {
    if (Object.keys(record).some(key => !["$from", "path"].includes(key)) ||
        typeof record.$from !== "string" ||
        (record.path !== undefined && typeof record.path !== "string"))
      throw new TypeError("Invalid workflow output reference.");
    let output = outputs.get(record.$from);
    if (output === undefined) throw new TypeError(`Workflow step ${record.$from} has not run.`);
    for (const segment of (record.path as string | undefined)?.split(".").filter(Boolean) ?? []) {
      if (segment === "__proto__" || segment === "constructor" || segment === "prototype" ||
          !output || typeof output !== "object" ||
          !Object.prototype.hasOwnProperty.call(output, segment))
        throw new TypeError(`Workflow output path is unavailable: ${record.$from}.${record.path}`);
      output = (output as Record<string, unknown>)[segment];
    }
    return output;
  }
  return Object.fromEntries(Object.entries(record).map(([key, item]) =>
    [key, resolveScientificWorkflowValue(item, outputs)]));
}

function dependenciesOf(value: unknown, dependencies: Set<string>): void {
  if (Array.isArray(value)) { value.forEach(item => dependenciesOf(item, dependencies)); return; }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  if ("$from" in record) {
    if (Object.keys(record).some(key => !["$from", "path"].includes(key)) ||
        typeof record.$from !== "string" ||
        (record.path !== undefined && typeof record.path !== "string"))
      throw new TypeError("Invalid workflow output reference.");
    dependencies.add(record.$from);
    return;
  }
  Object.values(record).forEach(item => dependenciesOf(item, dependencies));
}

/** Stable topological plan. Nodes may branch, join, and appear in any visual order. */
export function planScientificWorkflowGraph(steps: readonly ScientificWorkflowStep[]): ScientificWorkflowGraph {
  if (steps.length < 1 || steps.length > 32)
    throw new RangeError("A scientific workflow must contain 1 to 32 steps.");
  const byId = new Map<string, ScientificWorkflowStep>();
  for (const step of steps) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(step.id) || byId.has(step.id))
      throw new TypeError(`Invalid or duplicate workflow step: ${step.id}`);
    byId.set(step.id, step);
  }
  const waiting = new Map<string, Set<string>>();
  const edges: { from: string; to: string }[] = [];
  for (const step of steps) {
    const dependencies = new Set<string>();
    dependenciesOf(step.input, dependencies);
    dependenciesOf(step.parameters, dependencies);
    for (const dependency of dependencies) {
      if (!byId.has(dependency)) throw new TypeError(`Workflow step ${dependency} has not run or does not exist.`);
      edges.push({ from: dependency, to: step.id });
    }
    waiting.set(step.id, dependencies);
  }
  const ordered: ScientificWorkflowStep[] = [];
  const levels: Record<string, number> = {};
  while (waiting.size) {
    const ready = steps.filter(step => waiting.has(step.id) && waiting.get(step.id)!.size === 0);
    if (!ready.length) throw new TypeError("Workflow contains a dependency cycle.");
    for (const step of ready) {
      ordered.push(step);
      levels[step.id] = Math.max(0, ...edges.filter(edge => edge.to === step.id)
        .map(edge => levels[edge.from] + 1));
      waiting.delete(step.id);
      for (const dependencies of waiting.values()) dependencies.delete(step.id);
    }
  }
  return { steps: ordered, levels, edges };
}

/** Graph executor: each node runs after its dependencies and validates resolved ports. */
export async function runScientificWorkflow(args: {
  steps: readonly ScientificWorkflowStep[];
  host: ScientificOperationHost;
  bindings: Readonly<Record<string, ScientificWorkflowBinding>>;
}): Promise<ScientificWorkflowRun> {
  const graph = planScientificWorkflowGraph(args.steps);
  const outputs = new Map<string, unknown>();
  const completed: { id: string; operationId: string; resolvedInput: unknown;
    resolvedParameters: unknown; output: unknown }[] = [];
  for (const step of graph.steps) {
    const availability = resolveScientificOperationAvailability(step.operationId, args.host);
    const descriptor = availability.descriptor;
    const binding = args.bindings[step.operationId];
    if (!availability.available || !descriptor || !binding ||
        binding.implementationId !== descriptor.implementationId)
      throw new TypeError(`No verified workflow binding for ${step.operationId}.`);
    const input = resolveScientificWorkflowValue(step.input, outputs);
    const parameters = resolveScientificWorkflowValue(step.parameters, outputs);
    if (!validateDiscoveryJsonValue(descriptor.inputSchema, input) ||
        !validateDiscoveryJsonValue(descriptor.parameterSchema, parameters))
      throw new TypeError(`Workflow step ${step.id} does not match ${step.operationId} input contract.`);
    const output = toJson(await binding.execute(input, parameters));
    if (!validateDiscoveryJsonValue(descriptor.outputSchema, output))
      throw new TypeError(`Workflow step ${step.id} violates ${step.operationId} output contract.`);
    outputs.set(step.id, output);
    completed.push({ id: step.id, operationId: step.operationId,
      resolvedInput: toJson(input), resolvedParameters: toJson(parameters), output });
  }
  return { steps: completed };
}
