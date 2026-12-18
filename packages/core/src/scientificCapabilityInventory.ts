import {matchesScienceRunEvidence} from "./scientificRunReview";
import { MODULE_SCIENTIFIC_OPERATIONS } from "./moduleScientificOperations";
import { REVIEWED_SCIENTIFIC_REFERENCE_NOTES } from "./scientificReferenceNotes";
import { SCIENTIFIC_CAPABILITY_REGISTRY, SCIENTIFIC_MODULES,
  type ScientificModule, type ScientificResult } from
  "./scientificCapabilityRegistry";
import { MATH3D_PLATFORM_DISCOVERY, resolveScientificOperationAvailability,
  validateDiscoveryJsonValue, type ScientificOperationDescriptor,
  type ScientificOperationHost } from "./platformDiscovery";
import { inspectScientificResult, scientificWorkflowNode } from "./scientificOperationProducts";
import type { ScientificWorkflowStoredRun } from "./scientificWorkflowRecords";

export const SCIENTIFIC_MATURITY_LEVELS = ["C0", "C1", "C2", "C3", "C4", "C5"] as const;
export type ScientificMaturityLevel = typeof SCIENTIFIC_MATURITY_LEVELS[number];
export type ScientificInventoryEvidenceKind = "execution-test" | "typed-workflow" |
  "retained-result" | "reference-test" | "tolerance-report" | "benchmark-report" |
  "versioned-execution" | "headless-parity" | "portable-evidence";
export type ScientificInventoryEvidence = Readonly<{
  id: string;
  operationId: string;
  kind: ScientificInventoryEvidenceKind;
  reference: string;
  status: "passed";
}>;
export type ScientificInventoryWorkspaceFeature = Readonly<{
  id: string; title: string; description: string; group: string;
}>;
export type ScientificInventoryCurrentObject = Readonly<{
  module: ScientificModule;
  label: string;
  sourceReference: string;
  /** Only an explicit adapter may provide a candidate input for a current object. */
  operationInputs?: Readonly<Record<string, unknown>>;
}>;
export type ScientificApplicability = "no-object" | "verified-input" |
  "incompatible-input" | "unverified";

const canonicalJson = (value: unknown): string => JSON.stringify(value, (_key, item) =>
  item && typeof item === "object" && !Array.isArray(item) ?
    Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b))) : item);

/** Link only when a current-object adapter supplies the exact resolved input that ran. */
export function linkedWorkflowResultsForCurrentObject(currentObject: ScientificInventoryCurrentObject,
  runs: readonly ScientificWorkflowStoredRun[]): ScientificResult[] {
  if (!currentObject.operationInputs) return [];
  return runs.flatMap(run => run.steps.flatMap(step => {
    const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", step.operationId) as
      ScientificOperationDescriptor | null;
    const candidate = currentObject.operationInputs?.[step.operationId];
    if (descriptor?.kind !== "scientific-operations" || descriptor.module !== currentObject.module ||
        step.sourceReference !== currentObject.sourceReference ||
        candidate === undefined ||
        !validateDiscoveryJsonValue(descriptor.inputSchema, candidate) ||
        !validateDiscoveryJsonValue(descriptor.inputSchema, step.resolvedInput) ||
        canonicalJson(candidate) !== canonicalJson(step.resolvedInput) ||
        !inspectScientificResult(step.result)) return [];
    const linked = { ...step.result, sourceReference: currentObject.sourceReference };
    return inspectScientificResult(linked) ? [linked] : [];
  }));
}

const recorded = (operationId: string, kind: ScientificInventoryEvidenceKind,
  reference: string): ScientificInventoryEvidence => ({
  id: `${operationId}:${kind}`, operationId, kind, reference, status: "passed",
});

/** Evidence references point to executable checks or retained-result adapters, not self-declared levels. */
export const SCIENTIFIC_INVENTORY_EVIDENCE: readonly ScientificInventoryEvidence[] = Object.freeze([
  ...MODULE_SCIENTIFIC_OPERATIONS.map(operation => recorded(operation.id, "execution-test",
    "renderer/src/moduleScientificOperations.test.ts")),
  ...MODULE_SCIENTIFIC_OPERATIONS.flatMap(operation => [
    recorded(operation.id, "typed-workflow", "renderer/src/scientificWorkflowRecords.test.ts"),
    recorded(operation.id, "retained-result", "renderer/src/scientificWorkflowRecords.test.ts"),
    recorded(operation.id, "reference-test", operation.id in REVIEWED_SCIENTIFIC_REFERENCE_NOTES
      ? "renderer/src/moduleScientificOperations.test.ts" :
      "renderer/src/cataloguedCapabilityValidation.test.ts"),
    recorded(operation.id, "tolerance-report", operation.id in REVIEWED_SCIENTIFIC_REFERENCE_NOTES
      ? "renderer/src/moduleScientificOperations.test.ts" :
      "renderer/src/cataloguedCapabilityValidation.test.ts"),
    recorded(operation.id, "benchmark-report", "renderer/src/scientificOperationValidation.test.ts"),
  ]),
  recorded("surface.curvature.compute", "execution-test", "renderer/src/surfaceAnalysis/surfaceCurvature.test.ts"),
  recorded("surface.curvature.compute", "typed-workflow", "renderer/src/scientificCapabilityInventory.test.ts"),
  recorded("surface.curvature.compute", "retained-result", "renderer/src/surfaceAnalysis/surfaceCurvature.test.ts"),
  recorded("surface.curvature.compute", "reference-test", "renderer/src/scientificOperationValidation.test.ts"),
  recorded("surface.curvature.compute", "tolerance-report", "renderer/src/scientificOperationValidation.test.ts"),
  recorded("surface.curvature.compute", "benchmark-report", "renderer/src/scientificOperationValidation.test.ts"),
  recorded("surface.curvature.parametric", "execution-test",
    "renderer/src/surfaceAnalysis/parametricCurvatureOperation.test.ts"),
  recorded("surface.curvature.parametric", "typed-workflow",
    "renderer/src/scientificWorkflowRecords.test.ts"),
  recorded("surface.curvature.parametric", "retained-result",
    "renderer/src/scientificWorkflowRecords.test.ts"),
  recorded("surface.curvature.parametric", "reference-test",
    "renderer/src/surfaceAnalysis/parametricCurvatureValidation.test.ts"),
  recorded("surface.curvature.parametric", "tolerance-report",
    "renderer/src/surfaceAnalysis/parametricCurvatureValidation.test.ts"),
  recorded("surface.curvature.parametric", "benchmark-report",
    "renderer/src/surfaceAnalysis/parametricCurvatureValidation.test.ts"),
  recorded("surface.curvature.analytic-reference", "execution-test",
    "renderer/src/surfaceAnalysis/analyticCurvatureOperation.test.ts"),
  recorded("surface.curvature.analytic-reference", "typed-workflow",
    "renderer/src/scientificWorkflowRecords.test.ts"),
  recorded("surface.curvature.analytic-reference", "retained-result",
    "renderer/src/scientificWorkflowRecords.test.ts"),
  recorded("surface.curvature.analytic-reference", "reference-test",
    "renderer/src/scientificOperationValidation.test.ts"),
  recorded("surface.curvature.analytic-reference", "tolerance-report",
    "renderer/src/scientificOperationValidation.test.ts"),
  recorded("surface.curvature.analytic-reference", "benchmark-report",
    "renderer/src/scientificOperationValidation.test.ts"),
  recorded("mesh.normals.compute", "execution-test", "renderer/src/mesh/meshNormalsOperation.test.ts"),
  recorded("mesh.normals.compute", "typed-workflow", "renderer/src/scientificWorkflow.test.ts"),
  recorded("mesh.normals.compute", "retained-result", "renderer/src/scientificWorkflowRecords.test.ts"),
  recorded("mesh.normals.compute", "reference-test", "renderer/src/scientificOperationValidation.test.ts"),
  recorded("mesh.normals.compute", "tolerance-report", "renderer/src/scientificOperationValidation.test.ts"),
  recorded("mesh.normals.compute", "benchmark-report", "renderer/src/scientificOperationValidation.test.ts"),
]);

const evidenceKinds = (operationId: string, evidence: readonly ScientificInventoryEvidence[]) =>
  new Set(evidence.filter(record => record.operationId === operationId && record.status === "passed" &&
    record.reference.trim().length > 0).map(record => record.kind));

/** Maturity is derived from the contract and recorded evidence. Host availability is evaluated elsewhere. */
export function scientificOperationMaturity(descriptor: ScientificOperationDescriptor,
  evidence: readonly ScientificInventoryEvidence[] = SCIENTIFIC_INVENTORY_EVIDENCE,
  projectPackage?:string): ScientificMaturityLevel {
  if (descriptor.schemaCompleteness !== "complete" || !descriptor.id || !descriptor.version ||
      !descriptor.description.trim() || !descriptor.inputSchema || !descriptor.outputSchema) return "C0";
  const kinds = evidenceKinds(descriptor.id, evidence);
  if (!kinds.has("execution-test")) return "C1";
  if (!kinds.has("typed-workflow") || !kinds.has("retained-result")) return "C2";
  if (!["reference-test", "tolerance-report", "benchmark-report"].every(kind =>
    kinds.has(kind as ScientificInventoryEvidenceKind))) return "C3";
  if (!["versioned-execution", "headless-parity", "portable-evidence"].every(kind =>
    kinds.has(kind as ScientificInventoryEvidenceKind))) return "C4";
  return projectPackage && matchesScienceRunEvidence(descriptor,projectPackage,evidence) ? "C5" : "C4";
}

const maturityRank = (level: ScientificMaturityLevel) => SCIENTIFIC_MATURITY_LEVELS.indexOf(level);

export const SCIENTIFIC_WORKSPACE_GROUPS = ["Create", "Edit", "View", "Analyze", "Export", "Study"] as const;
export type ScientificWorkspaceGroup = typeof SCIENTIFIC_WORKSPACE_GROUPS[number];

/** Counts workspace entries and operations separately; neither is assumed to map one-to-one to the other. */
export function createScientificCapabilityCoverage(args: {
  workspaceFeatures: Readonly<Record<ScientificModule, readonly { group: string }[]>>;
  host: ScientificOperationHost;
  apiBindings: Readonly<Record<string, { implementationId: string }>>;
  evidence?: readonly ScientificInventoryEvidence[];
}) {
  const evidence = args.evidence ?? SCIENTIFIC_INVENTORY_EVIDENCE;
  const allDescriptors = MATH3D_PLATFORM_DISCOVERY.list("scientific-operations")
    .filter((entry): entry is ScientificOperationDescriptor => entry.kind === "scientific-operations");
  return SCIENTIFIC_MODULES.map(module => {
    const features = args.workspaceFeatures[module];
    const descriptors = allDescriptors.filter(descriptor => descriptor.module === module);
    const levels = descriptors.map(descriptor => ({ descriptor,
      rank: maturityRank(scientificOperationMaturity(descriptor, evidence)) }));
    const byCategory = Object.fromEntries(SCIENTIFIC_WORKSPACE_GROUPS.map(group =>
      [group, features.filter(feature => feature.group === group).length])) as
      Record<ScientificWorkspaceGroup, number>;
    return {
      module,
      workspaceFeatures: features.length,
      byCategory,
      scientificCapabilities: SCIENTIFIC_CAPABILITY_REGISTRY.forModule(module).length,
      registeredOperations: descriptors.length,
      registeredKinds: {
        constructors: MATH3D_PLATFORM_DISCOVERY.registeredFunctions(module, "constructors").length,
        operations: descriptors.filter(descriptor => descriptor.status === "registered").length,
        commands: MATH3D_PLATFORM_DISCOVERY.registeredFunctions(module, "commands").length,
        visualizations: MATH3D_PLATFORM_DISCOVERY.registeredFunctions(module, "visualizations").length,
        validators: MATH3D_PLATFORM_DISCOVERY.registeredFunctions(module, "validators").length,
        exporters: MATH3D_PLATFORM_DISCOVERY.registeredFunctions(module, "exporters").length,
      },
      availableHere: descriptors.filter(descriptor =>
        resolveScientificOperationAvailability(descriptor.id, args.host).available).length,
      executable: levels.filter(item => item.rank >= maturityRank("C2")).length,
      workflowReady: levels.filter(item => item.rank >= maturityRank("C3")).length,
      validated: levels.filter(item => item.rank >= maturityRank("C4")).length,
      reproducible: levels.filter(item => item.rank >= maturityRank("C5")).length,
      apiReady: descriptors.filter(descriptor =>
        descriptor.schemaCompleteness === "complete" && descriptor.headlessSupported &&
        descriptor.environments.includes("server") &&
        args.apiBindings[descriptor.id]?.implementationId === descriptor.implementationId).length,
    };
  });
}

export function createScientificCapabilityInventory(args: {
  module: ScientificModule;
  host: ScientificOperationHost;
  workspaceFeatures: readonly ScientificInventoryWorkspaceFeature[];
  currentObject?: ScientificInventoryCurrentObject | null;
  results?: readonly ScientificResult[];
  workflowRuns?: readonly ScientificWorkflowStoredRun[];
  evidence?: readonly ScientificInventoryEvidence[];
}) {
  const evidence = args.evidence ?? SCIENTIFIC_INVENTORY_EVIDENCE;
  const descriptors = MATH3D_PLATFORM_DISCOVERY.list("scientific-operations")
    .filter((entry): entry is ScientificOperationDescriptor =>
      entry.kind === "scientific-operations" &&
      (entry as ScientificOperationDescriptor).module === args.module);
  const operationMaturity = Object.fromEntries(descriptors.map(descriptor =>
    [descriptor.id, scientificOperationMaturity(descriptor, evidence)])) as Record<string, ScientificMaturityLevel>;
  const capabilities = SCIENTIFIC_CAPABILITY_REGISTRY.forModule(args.module).map(capability => {
    const operations = descriptors.filter(descriptor => descriptor.capabilityIds.includes(capability.id));
    const maturity = operations.reduce<ScientificMaturityLevel>((level, operation) =>
      maturityRank(operationMaturity[operation.id]) > maturityRank(level)
        ? operationMaturity[operation.id] : level, "C0");
    return { id: capability.id, title: capability.title, kind: "capability" as const, maturity,
      operationIds: operations.map(operation => operation.id) };
  });
  const workspace = args.workspaceFeatures.map(feature => ({
    id: feature.id, title: feature.title, description: feature.description, group: feature.group,
    kind: "workspace" as const, maturity: "C0" as const, operationIds: [] as string[],
  }));
  const currentObject = args.currentObject?.module === args.module ? args.currentObject : null;
  const contextual = descriptors.map(descriptor => {
    const availableHere = resolveScientificOperationAvailability(descriptor.id, args.host).available;
    const supplied = currentObject?.operationInputs &&
      Object.prototype.hasOwnProperty.call(currentObject.operationInputs, descriptor.id);
    const applicability: ScientificApplicability = !currentObject ? "no-object" : !supplied
      ? "unverified" : validateDiscoveryJsonValue(descriptor.inputSchema,
        currentObject.operationInputs![descriptor.id]) ? "verified-input" : "incompatible-input";
    return { operationId: descriptor.id, title: descriptor.title, applicability, availableHere };
  });
  const candidates = [...(args.results ?? []), ...(currentObject ?
    linkedWorkflowResultsForCurrentObject(currentObject, args.workflowRuns ?? []) : [])];
  const results = candidates.filter(result =>
    currentObject && result.sourceReference === currentObject.sourceReference &&
    descriptors.some(descriptor => descriptor.id === result.operationId) &&
    inspectScientificResult(result) !== null);
  return {
    module: args.module, currentObject, capabilities, workspace, operationMaturity, contextual, results,
    resultValidation: results.map(result => ({ executionId: result.executionId,
      contract: "checked" as const, scientificReference: "not-recorded" as const })),
    api: descriptors.filter(descriptor => descriptor.schemaCompleteness === "complete"),
    workflow: descriptors.map(descriptor => scientificWorkflowNode(descriptor, args.host))
      .filter((node): node is NonNullable<typeof node> => node !== null),
  };
}
