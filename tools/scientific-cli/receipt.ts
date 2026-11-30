import { createHash } from "node:crypto";
import { MATH3D_PLATFORM_DISCOVERY, planScientificWorkflowGraph,
  selectScientificWorkflowSteps, validateDiscoveryJsonValue,
  type ScientificOperationDescriptor, type ScientificWorkflowExecutionMode,
  type ScientificWorkflowStep } from "@math3d/core";

type JsonRecord = Record<string, unknown>;
type Contract = { operationId: string; version: string; implementationId: string };

const record = (value: unknown): value is JsonRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) =>
  record(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0)) : item);

const digest = (value: unknown): string => createHash("sha256").update(canonical(value)).digest("hex");

const currentDescriptor = (contract: Contract): ScientificOperationDescriptor => {
  const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",
    contract.operationId) as ScientificOperationDescriptor | null;
  if (!descriptor || descriptor.kind !== "scientific-operations" ||
      descriptor.schemaCompleteness !== "complete" ||
      descriptor.version !== contract.version ||
      descriptor.implementationId !== contract.implementationId)
    throw new TypeError(`Receipt contract is unavailable or changed: ${contract.operationId}`);
  return descriptor;
};

/** Integrity and current-contract evidence; no mathematical validation claim. */
export function createScientificCliReceipt(input: {
  kind: "operation" | "workflow";
  serverOrigin: string;
  request: unknown;
  result: unknown;
  descriptors: readonly ScientificOperationDescriptor[];
}) {
  const contracts = [...input.descriptors]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(({ id, version, implementationId }) => ({ operationId: id, version, implementationId }));
  const unsigned = { format: "math3d.scientific-cli-receipt", schemaVersion: 1,
    createdAt: new Date().toISOString(), kind: input.kind,
    serverOrigin: input.serverOrigin, request: input.request, result: input.result,
    contracts };
  return { ...unsigned, integrity: { algorithm: "sha256", digest: digest(unsigned) } };
}

/** Verify the bytes represented by the JSON and the contracts in this checkout. */
export function verifyScientificCliReceipt(value: unknown) {
  if (!record(value) || value.format !== "math3d.scientific-cli-receipt" ||
      value.schemaVersion !== 1 || !["operation", "workflow"].includes(String(value.kind)) ||
      typeof value.createdAt !== "string" || typeof value.serverOrigin !== "string" ||
      !Array.isArray(value.contracts) || !record(value.integrity) ||
      value.integrity.algorithm !== "sha256" ||
      typeof value.integrity.digest !== "string" || !/^[a-f0-9]{64}$/.test(value.integrity.digest))
    throw new TypeError("Invalid scientific CLI receipt.");
  const { integrity, ...unsigned } = value;
  if (digest(unsigned) !== integrity.digest)
    throw new TypeError("Scientific CLI receipt integrity mismatch.");
  const contracts = value.contracts as Contract[];
  if (!contracts.length || contracts.some(item => !record(item) ||
      typeof item.operationId !== "string" || typeof item.version !== "string" ||
      typeof item.implementationId !== "string") ||
      new Set(contracts.map(item => item.operationId)).size !== contracts.length)
    throw new TypeError("Invalid scientific CLI receipt contracts.");
  const descriptors = new Map(contracts.map(item => [item.operationId, currentDescriptor(item)]));
  if (!record(value.request) || !record(value.result))
    throw new TypeError("Invalid scientific CLI receipt request or result.");

  if (value.kind === "operation") {
    const request = value.request, result = value.result;
    const descriptor = descriptors.get(String(request.operationId));
    if (contracts.length !== 1 || !descriptor || result.operationId !== descriptor.id ||
        result.operationVersion !== descriptor.version ||
        !validateDiscoveryJsonValue(descriptor.inputSchema, request.input) ||
        !validateDiscoveryJsonValue(descriptor.parameterSchema, request.parameters) ||
        !validateDiscoveryJsonValue(descriptor.outputSchema, result.output))
      throw new TypeError("Scientific CLI receipt violates its operation contract.");
  } else {
    const request = value.request, result = value.result;
    const steps = request.steps;
    const mode = request.mode as ScientificWorkflowExecutionMode;
    const selectedId = request.selectedId as string | undefined;
    if (!Array.isArray(steps) || !["all", "selected", "downstream", "missing"].includes(mode) ||
        result.kind !== "workflow-run" || result.mode !== mode ||
        result.selectedId !== selectedId || !record(result.result) ||
        !Array.isArray(result.result.steps))
      throw new TypeError("Invalid scientific CLI workflow receipt.");
    const planned = selectScientificWorkflowSteps(
      planScientificWorkflowGraph(steps as ScientificWorkflowStep[]), mode, selectedId);
    const outputs = result.result.steps as JsonRecord[];
    const byId = new Map(outputs.map(item => [item.id, item]));
    if (contracts.length !== new Set(steps.map(item => item.operationId)).size ||
        steps.some(item => !descriptors.has(item.operationId)) ||
        outputs.length !== planned.length || byId.size !== planned.length ||
        planned.some(step => {
          const output = byId.get(step.id);
          const descriptor = descriptors.get(step.operationId)!;
          return !output || output.operationId !== step.operationId ||
            output.operationVersion !== descriptor.version ||
            output.implementationId !== descriptor.implementationId ||
            !validateDiscoveryJsonValue(descriptor.inputSchema, output.resolvedInput) ||
            !validateDiscoveryJsonValue(descriptor.parameterSchema, output.resolvedParameters) ||
            !validateDiscoveryJsonValue(descriptor.outputSchema, output.output);
        }))
      throw new TypeError("Scientific CLI workflow receipt violates its contracts.");
  }
  return { valid: true, kind: value.kind, createdAt: value.createdAt,
    operationIds: contracts.map(item => item.operationId), integrity: "sha256" };
}
