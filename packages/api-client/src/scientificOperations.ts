import { listAvailableScientificOperations, MATH3D_PLATFORM_DISCOVERY,
  scientificOperationMarkdown, generatableScientificWorkflowNodes,
  validateDiscoveryJsonValue, planScientificWorkflowGraph, selectScientificWorkflowSteps,
  type ScientificOperationDescriptor, type ScientificWorkflowStep,
  type ScientificWorkflowExecutionMode, type ScientificWorkflowPreflight } from "@math3d/core";

/** Registry descriptors for API documentation; registration alone never implies server execution. */
export const listApiScientificOperationDescriptors = (): readonly ScientificOperationDescriptor[] =>
  MATH3D_PLATFORM_DISCOVERY.list("scientific-operations")
    .filter((entry): entry is ScientificOperationDescriptor => entry.kind === "scientific-operations");

/** A server advertises only the implementation IDs it has actually bound. */
export const discoverApiScientificOperations = (
  verifiedImplementationIds: readonly string[] = [],
): readonly ScientificOperationDescriptor[] =>
  listAvailableScientificOperations({ environment: "server", implementations: verifiedImplementationIds });

/** Documentation is generated from the same contracts used for discovery. */
export const apiScientificOperationDocumentation = (id: string): string | null => {
  const descriptor = listApiScientificOperationDescriptors().find(item => item.id === id);
  return descriptor ? scientificOperationMarkdown(descriptor) : null;
};

/** A workflow editor can request only nodes backed by this server's verified implementations. */
export const apiScientificWorkflowNodes = (verifiedImplementationIds: readonly string[] = []) =>
  generatableScientificWorkflowNodes({ environment: "server", implementations: verifiedImplementationIds });

/** Connect to a running Math3D scientific API and verify its bound contracts. */
export async function connectApiScientificOperations(baseUrl: string,
  fetcher: typeof fetch = fetch) {
  const origin = new URL(baseUrl);
  if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password)
    throw new TypeError("Expected an HTTP(S) scientific API origin.");
  const endpoint = origin.href.replace(/\/$/, "");
  const discoveryResponse = await fetcher(`${endpoint}/v1/operations`);
  if (!discoveryResponse.ok) throw new Error(`Scientific API discovery failed: ${discoveryResponse.status}`);
  const discovery = await discoveryResponse.json() as { operations?: ScientificOperationDescriptor[];
    verifiedImplementationIds?: string[] };
  if (!Array.isArray(discovery.operations) || !Array.isArray(discovery.verifiedImplementationIds))
    throw new TypeError("Scientific API did not report verified bindings.");
  const verified = discoverApiScientificOperations(discovery.verifiedImplementationIds)
    .filter(local => discovery.operations!.some(remote => remote.id === local.id &&
      remote.version === local.version && remote.implementationId === local.implementationId));
  const byId = new Map(verified.map(descriptor => [descriptor.id, descriptor]));
  return Object.freeze({
    operations: verified,
    execute: async (id: string, input: unknown, parameters: unknown = {}): Promise<unknown> => {
      const descriptor = byId.get(id);
      if (!descriptor) throw new TypeError(`No verified server operation: ${id}`);
      if (!validateDiscoveryJsonValue(descriptor.inputSchema, input) ||
          !validateDiscoveryJsonValue(descriptor.parameterSchema, parameters))
        throw new TypeError(`Invalid input or parameters for ${id}`);
      const response = await fetcher(`${endpoint}/v1/operations/${encodeURIComponent(id)}/execute`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, parameters }),
      });
      if (!response.ok) throw new Error(`Scientific API execution failed: ${response.status}`);
      const envelope = await response.json() as { operationId?: string; output?: unknown };
      if (envelope.operationId !== id || !validateDiscoveryJsonValue(descriptor.outputSchema, envelope.output))
        throw new TypeError(`Scientific API returned an invalid result for ${id}`);
      return envelope.output;
    },
    runWorkflow: async (steps: readonly ScientificWorkflowStep[], options?: {
      mode?: ScientificWorkflowExecutionMode; selectedId?: string }): Promise<unknown> => {
      if (steps.some(step => !byId.has(step.operationId)))
        throw new TypeError("Workflow contains an unverified server operation.");
      const selected = selectScientificWorkflowSteps(planScientificWorkflowGraph(steps),
        options?.mode, options?.selectedId);
      const response = await fetcher(`${endpoint}/v1/workflows/execute`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ steps, ...options }) });
      if (!response.ok) throw new Error(`Scientific API workflow failed: ${response.status}`);
      const result = await response.json() as { steps?: {
        id?: string; operationId?: string; output?: unknown }[] };
      const completed = new Map(result.steps?.map(step => [step.id, step]) ?? []);
      if (!Array.isArray(result.steps) || result.steps.length !== selected.length ||
          completed.size !== selected.length || selected.some(step => {
            const output = completed.get(step.id);
            return output?.operationId !== step.operationId ||
              !validateDiscoveryJsonValue(byId.get(step.operationId)!.outputSchema, output?.output);
          }))
        throw new TypeError("Scientific API returned an invalid workflow result.");
      return result;
    },
    preflightWorkflow: async (steps: readonly ScientificWorkflowStep[], options?: {
      mode?: ScientificWorkflowExecutionMode; selectedId?: string }): Promise<ScientificWorkflowPreflight> => {
      if (steps.some(step => !byId.has(step.operationId)))
        throw new TypeError("Workflow contains an unverified server operation.");
      const selected = selectScientificWorkflowSteps(planScientificWorkflowGraph(steps),
        options?.mode, options?.selectedId);
      const response = await fetcher(`${endpoint}/v1/workflows/execute`, { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steps, ...options, dryRun: true }) });
      if (!response.ok) throw new Error(`Scientific API preflight failed: ${response.status}`);
      const report = await response.json() as ScientificWorkflowPreflight;
      if (!Array.isArray(report.selectedIds) || !Array.isArray(report.checks) ||
          report.selectedIds.length !== selected.length ||
          report.selectedIds.some((id, at) => id !== selected[at].id) ||
          report.checks.length !== selected.length)
        throw new TypeError("Scientific API returned an invalid workflow preflight.");
      return report;
    },
  });
}
