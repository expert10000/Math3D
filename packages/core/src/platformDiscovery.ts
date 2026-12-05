import { SCIENTIFIC_CAPABILITY_REGISTRY, type ScientificEnvironment, type ScientificModule,
  scientificModuleForWorkerOperation, type ScientificOperation } from "./scientificCapabilityRegistry";
import { MATH3D_WORKER_OPERATION_REGISTRY } from "./workerOperationRegistry";
import { GRAPH2D_PLATFORM_FUNCTIONS } from "./graph2dPlatformFunctions";
import { MODULE_SCIENTIFIC_OPERATIONS, moduleScientificOperationParameterSchema } from "./moduleScientificOperations";
import { REVIEWED_SCIENTIFIC_REFERENCE_NOTES } from "./scientificReferenceNotes";

/** Numeric top-level outputs can be retained as measured values without guessing units. */
export const moduleOperationMetricIds = (operation: {
  id: string; outputSchema: DiscoveryJsonSchema;
}): readonly string[] => Object.entries(operation.outputSchema.properties ?? {})
  .filter(([, schema]) => schema.type === "number" || schema.type === "integer")
  .map(([field]) => `metric.${operation.id}.${field}`);

export const PLATFORM_REGISTRY_KINDS = [
  "constructors", "scientific-operations", "mathematical-objects", "computational-methods",
  "scientific-features", "visualizations", "ui-routes", "commands", "metrics",
  "validators", "workflows", "journeys", "runtime-providers", "exporters",
] as const;
export type PlatformRegistryKind = typeof PLATFORM_REGISTRY_KINDS[number];

/** A deliberately small JSON Schema subset for discoverable contracts. */
export type DiscoveryJsonSchema = Readonly<{
  type?: "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";
  description?: string;
  properties?: Readonly<Record<string, DiscoveryJsonSchema>>;
  items?: DiscoveryJsonSchema;
  anyOf?: readonly DiscoveryJsonSchema[];
  enum?: readonly (string | number | boolean | null)[];
  required?: readonly string[];
  additionalProperties?: boolean;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  default?: string | number | boolean;
  /** Valid starter value for a generated editor; execution still validates it. */
  example?: unknown;
}>;

export type PlatformDescriptor = Readonly<{
  kind: PlatformRegistryKind;
  id: string;
  version: string;
  title: string;
  description: string;
  /** Catalogued entries are discoverable design intent, not enabled UI or runtime claims. */
  status: "catalogued" | "registered";
  references: Readonly<Partial<Record<PlatformRegistryKind, readonly string[]>>>;
}>;

export type ScientificOperationDescriptor = PlatformDescriptor & ScientificOperation & Readonly<{
  kind: "scientific-operations";
  module: string;
  category: string;
  inputSchema: DiscoveryJsonSchema;
  parameterSchema: DiscoveryJsonSchema;
  outputSchema: DiscoveryJsonSchema;
  supportedMethods: readonly string[];
  requiredCapabilities: readonly string[];
  visualizationIds: readonly string[];
  validatorIds: readonly string[];
  headlessSupported: boolean;
  cancellable: boolean;
  cacheable: boolean;
  deterministic: boolean;
  /** Partial schemas cannot yet drive generated parameter editors or SDK bindings. */
  schemaCompleteness: "partial" | "complete";
  /** Reviewed scientific notes; absent notes must never be inferred from a title or category. */
  scientificReference?: Readonly<{
    domain: string;
    reviewStatus?: "reviewed" | "bounded-summary";
    formulaLatex?: string;
    theory: string;
    method: string;
    limitations: readonly string[];
  }>;
}>;

/** These contracts describe different responsibilities; they do not inherit operation execution. */
export type ConstructorDescriptor = PlatformDescriptor & Readonly<{
  kind: "constructors"; module: ScientificModule; inputType: string;
  outputObjectType: string; workspaceFeatureId: string;
}>;
export type CommandDescriptor = PlatformDescriptor & Readonly<{
  kind: "commands"; module: ScientificModule; contextType: string;
  effect: string; workspaceFeatureId: string;
}>;
export type VisualizationDescriptor = PlatformDescriptor & Readonly<{
  kind: "visualizations"; module: ScientificModule; subjectTypes: readonly string[];
  workspaceFeatureId: string;
}>;
export type ValidatorDescriptor = PlatformDescriptor & Readonly<{
  kind: "validators"; module: ScientificModule; subjectTypes: readonly string[];
  reportType: string; implementationId: string;
}>;
export type ExporterDescriptor = PlatformDescriptor & Readonly<{
  kind: "exporters"; module: ScientificModule; artifactTypes: readonly string[];
  formatIds: readonly string[]; workspaceFeatureId: string;
}>;
export type PlatformFunctionalDescriptor = ConstructorDescriptor | CommandDescriptor |
  VisualizationDescriptor | ValidatorDescriptor | ExporterDescriptor;

export type DiscoveryEntry = PlatformDescriptor | ScientificOperationDescriptor | PlatformFunctionalDescriptor;

const functionalKinds = ["constructors", "commands", "visualizations", "validators", "exporters"] as const;
export type PlatformFunctionalKind = typeof functionalKinds[number];

function registeredFunctionalContractValid(entry: PlatformDescriptor): boolean {
  if (!functionalKinds.includes(entry.kind as PlatformFunctionalKind) || entry.status !== "registered") return true;
  const role = entry as PlatformFunctionalDescriptor;
  if (!role.module) return false;
  switch (role.kind) {
    case "constructors": return Boolean(role.inputType && role.outputObjectType && role.workspaceFeatureId);
    case "commands": return Boolean(role.contextType && role.effect && role.workspaceFeatureId);
    case "visualizations": return Boolean(role.subjectTypes?.length && role.workspaceFeatureId);
    case "validators": return Boolean(role.subjectTypes?.length && role.reportType && role.implementationId);
    case "exporters": return Boolean(role.artifactTypes?.length && role.formatIds?.length && role.workspaceFeatureId);
    default: return false;
  }
}

export type ScientificOperationHost = Readonly<{
  environment: ScientificEnvironment;
  /** Implementations proven available by this host. An empty list advertises no operation. */
  implementations: readonly string[];
}>;

export function createPlatformDiscovery(entries: readonly DiscoveryEntry[],
  capabilityRegistry: typeof SCIENTIFIC_CAPABILITY_REGISTRY = SCIENTIFIC_CAPABILITY_REGISTRY) {
  const registries = new Map<PlatformRegistryKind, Map<string, DiscoveryEntry>>();
  for (const kind of PLATFORM_REGISTRY_KINDS) registries.set(kind, new Map());
  const globalIds = new Set<string>();
  for (const entry of entries) {
    const registry = registries.get(entry.kind);
    if (!registry || globalIds.has(entry.id) || !/^\d+\.\d+\.\d+$/.test(entry.version) ||
        !registeredFunctionalContractValid(entry))
      throw new TypeError(`Invalid or duplicate platform descriptor: ${entry.id}`);
    globalIds.add(entry.id);
    registry.set(entry.id, Object.freeze(entry));
  }
  for (const entry of entries) {
    for (const [kind, ids] of Object.entries(entry.references) as [PlatformRegistryKind, readonly string[]][]) {
      if (!registries.has(kind) || ids.some(id => !registries.get(kind)?.has(id)))
        throw new TypeError(`Unresolved platform reference from ${entry.id} to ${kind}.`);
    }
    if (entry.kind === "scientific-operations") {
      const operation = entry as ScientificOperationDescriptor;
      const canonical = capabilityRegistry.getOperation(operation.id);
      if (!canonical || canonical.capabilityIds.join("|") !== operation.capabilityIds.join("|") ||
          canonical.implementationId !== operation.implementationId ||
          canonical.capabilityIds.join("|") !== operation.requiredCapabilities.join("|") ||
          operation.requiredCapabilities.some(id => !capabilityRegistry.getCapability(id)) ||
          operation.visualizationIds.join("|") !== (operation.references.visualizations ?? []).join("|") ||
          operation.validatorIds.join("|") !== (operation.references.validators ?? []).join("|") ||
          operation.supportedMethods.some(id => !(operation.references["computational-methods"] ?? []).includes(id)))
        throw new TypeError(`Scientific operation diverges from its capability registration: ${operation.id}`);
    }
  }
  return Object.freeze({
    list: (kind: PlatformRegistryKind): readonly DiscoveryEntry[] => Object.freeze([...registries.get(kind)!.values()]),
    get: (kind: PlatformRegistryKind, id: string): DiscoveryEntry | null => registries.get(kind)?.get(id) ?? null,
    related: (kind: PlatformRegistryKind, id: string, target: PlatformRegistryKind): readonly DiscoveryEntry[] => {
      const entry = registries.get(kind)?.get(id);
      return Object.freeze((entry?.references[target] ?? []).map(ref => registries.get(target)!.get(ref)!));
    },
    executableOperation: (id: string, environment: ScientificEnvironment,
      implementationAvailable: (id: string) => boolean): ScientificOperationDescriptor | null => {
      const descriptor = registries.get("scientific-operations")!.get(id) as ScientificOperationDescriptor | undefined;
      return descriptor?.status === "registered" && descriptor.schemaCompleteness === "complete" &&
        descriptor.environments.includes(environment) &&
        implementationAvailable(descriptor.implementationId) ? descriptor : null;
    },
    generatableOperations: (environment: ScientificEnvironment,
      implementationAvailable: (id: string) => boolean): readonly ScientificOperationDescriptor[] => Object.freeze(
      [...registries.get("scientific-operations")!.values()].filter((entry): entry is ScientificOperationDescriptor =>
        entry.kind === "scientific-operations" && entry.status === "registered" &&
        (entry as ScientificOperationDescriptor).schemaCompleteness === "complete" &&
        (entry as ScientificOperationDescriptor).environments.includes(environment) &&
        implementationAvailable((entry as ScientificOperationDescriptor).implementationId))),
    registeredFunctions: <K extends PlatformFunctionalKind>(module: ScientificModule, kind: K):
      readonly Extract<PlatformFunctionalDescriptor, { kind: K }>[] => Object.freeze(
      [...registries.get(kind)!.values()].filter(item =>
        item.status === "registered" && (item as PlatformFunctionalDescriptor).module === module) as
        Array<Extract<PlatformFunctionalDescriptor, { kind: K }>>),
  });
}

const entry = (kind: PlatformRegistryKind, id: string, title: string,
  references: PlatformDescriptor["references"] = {}): PlatformDescriptor => ({
  kind, id, version: "0.1.0", title, description: `${title} discovery entry.`,
  status: "catalogued", references,
});
const registeredEntry = (kind: PlatformRegistryKind, id: string, title: string): PlatformDescriptor =>
  ({ ...entry(kind, id, title), status: "registered", version: "1.0.0" });
const curvatureMetricIds = ["metric.sampleCount", "metric.validSamples", "metric.K.mean",
  "metric.K.rms", "metric.H.mean", "metric.H.rms", "metric.k1.mean", "metric.k1.rms",
  "metric.k2.mean", "metric.k2.rms", "metric.computeTimeMs"] as const;

const curvatureOperation = SCIENTIFIC_CAPABILITY_REGISTRY.getOperation("surface.curvature.compute")!;
const numericValue: DiscoveryJsonSchema = { anyOf: [{ type: "number" }, { type: "null" }] };
const numericArray: DiscoveryJsonSchema = { type: "array", items: numericValue };
const byteArray: DiscoveryJsonSchema = { type: "array", items: { type: "integer", minimum: 0 } };
const statistics: DiscoveryJsonSchema = { type: "object", additionalProperties: false,
  properties: {
    min: { type: "number" }, max: { type: "number" }, mean: { type: "number" },
    rms: { type: "number" }, std: { type: "number" }, median: { type: "number" },
    p05: { type: "number" }, p25: { type: "number" }, p75: { type: "number" }, p95: { type: "number" },
    count: { type: "integer", minimum: 0 }, minIndex: { type: "integer", minimum: 0 },
    maxIndex: { type: "integer", minimum: 0 }, histogram: { type: "array", items: {
      type: "object", additionalProperties: false, properties: {
        min: { type: "number" }, max: { type: "number" }, count: { type: "integer", minimum: 0 },
      }, required: ["min", "max", "count"],
    } },
  }, required: ["min", "max", "mean", "rms", "std", "median", "p05", "p25", "p75", "p95",
    "count", "minIndex", "maxIndex", "histogram"] };
const statisticsOrNull: DiscoveryJsonSchema = { anyOf: [statistics, { type: "null" }] };
const scalarNames = ["K", "H", "k1", "k2", "shapeIndex", "curvedness"] as const;
const curvatureInputSchema: DiscoveryJsonSchema = { type: "object", additionalProperties: false,
  properties: { surfaceSamples: { type: "object", additionalProperties: false, properties: {
    sampleCount: { type: "integer", minimum: 1 }, parameters: numericArray, positions: numericArray,
    K: numericArray, H: numericArray, k1: numericArray, k2: numericArray,
    d1: numericArray, d2: numericArray,
    validityMask: byteArray, uncertaintyMask: byteArray, degeneracyMask: byteArray,
    singularityMask: byteArray, umbilicMask: byteArray, directionValidityMask: byteArray,
  }, required: ["sampleCount", "K", "H", "k1", "k2"] } }, required: ["surfaceSamples"] };
const curvatureParameterSchema: DiscoveryJsonSchema = { type: "object", additionalProperties: false,
  properties: {
    absoluteTolerance: { type: "number", minimum: 0 }, relativeTolerance: { type: "number", minimum: 0 },
    histogramBins: { type: "integer", minimum: 1, default: 16 }, palette: { type: "string" },
    inverted: { type: "boolean" }, rangeMode: { type: "string",
      enum: ["automatic", "manual", "percentile", "symmetric"] },
    range: { anyOf: [{ type: "object", additionalProperties: false,
      properties: { min: { type: "number" }, max: { type: "number" } }, required: ["min", "max"] },
    { type: "null" }] },
    percentileRange: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 },
    lengthUnit: { type: "string" },
  } };
const curvatureOutputSchema: DiscoveryJsonSchema = { type: "object", additionalProperties: false,
  properties: {
    kind: { type: "string", enum: ["curvature"] }, sampleCount: { type: "integer", minimum: 1 },
    parameters: numericArray, positions: numericArray, gaussianCurvature: numericArray,
    meanCurvature: numericArray, principalCurvatures: numericArray, principalDirections: numericArray,
    shapeIndex: numericArray, curvedness: numericArray, classificationCodes: byteArray,
    classificationLabels: { type: "array", items: { type: "string" } },
    classificationCounts: { type: "object", additionalProperties: false,
      properties: Object.fromEntries(["invalid", "flat", "elliptic", "hyperbolic", "parabolic", "umbilic"]
        .map(name => [name, { type: "integer", minimum: 0 }])),
      required: ["invalid", "flat", "elliptic", "hyperbolic", "parabolic", "umbilic"] },
    regions: { type: "array", items: { type: "object", additionalProperties: false,
      properties: { classification: { type: "string" }, indices: byteArray },
      required: ["classification", "indices"] } },
    validityMask: byteArray, uncertaintyMask: byteArray, directionValidityMask: byteArray,
    validDomainCount: { type: "integer", minimum: 0 },
    units: { type: "object", additionalProperties: false,
      properties: Object.fromEntries(["K", "H", "k1", "k2", "shapeIndex", "curvedness", "d1", "d2"]
        .map(name => [name, { type: "string" }])),
      required: ["K", "H", "k1", "k2", "shapeIndex", "curvedness", "d1", "d2"] },
    statistics: { type: "object", additionalProperties: false,
      properties: Object.fromEntries(scalarNames.map(name => [name, statisticsOrNull])),
      required: scalarNames },
    display: { type: "object", additionalProperties: false,
      properties: { palette: { type: "string" }, inverted: { type: "boolean" },
        rangeMode: { type: "string", enum: ["automatic", "manual", "percentile", "symmetric"] },
        range: { anyOf: [{ type: "object", additionalProperties: false,
          properties: { min: { type: "number" }, max: { type: "number" } }, required: ["min", "max"] },
        { type: "null" }] },
        percentileRange: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 },
      }, required: ["palette", "inverted", "rangeMode", "range"] },
  }, required: ["kind", "sampleCount", "parameters", "positions", "gaussianCurvature", "meanCurvature",
    "principalCurvatures", "principalDirections", "shapeIndex", "curvedness", "classificationCodes",
    "classificationLabels", "classificationCounts", "regions", "validityMask", "uncertaintyMask",
    "directionValidityMask", "validDomainCount", "units", "statistics", "display"] };
const surfaceCurvatureDescriptor: ScientificOperationDescriptor = {
  ...curvatureOperation, kind: "scientific-operations", status: "registered",
  title: "Compute Surface curvature field", description: "Compute sampled curvature and statistics for a Surface.",
  module: "surface", category: "differential-geometry", schemaCompleteness: "complete",
  scientificReference: { domain: "Differential geometry", reviewStatus: "reviewed",
    formulaLatex: "K=k_1k_2,\\qquad H=\\tfrac12(k_1+k_2)",
    theory: "Gaussian and mean curvature summarize the principal curvatures of each supplied Surface sample.",
    method: "The operation aggregates supplied differential samples into scalar fields, masks, classifications, and descriptive statistics.",
    limitations: ["The operation consumes already sampled curvature values; it does not derive them from an arbitrary Surface definition.",
      "Invalid or degenerate samples are represented by masks and require inspection before interpretation."],
  },
  inputSchema: curvatureInputSchema, parameterSchema: curvatureParameterSchema,
  outputSchema: curvatureOutputSchema,
  supportedMethods: ["surface.curvature.sampled-numerical"],
  requiredCapabilities: curvatureOperation.capabilityIds,
  visualizationIds: ["view.scalarField", "view.histogram"],
  validatorIds: ["validation.finite-values", "validation.domain-coverage"],
  headlessSupported: true, cancellable: true, cacheable: true, deterministic: true,
  references: {
    "computational-methods": ["surface.curvature.sampled-numerical"],
    "scientific-features": ["surface.gaussianCurvature"],
    visualizations: ["view.scalarField", "view.histogram"],
    validators: ["validation.finite-values", "validation.domain-coverage"],
    "ui-routes": ["workspace.surfaces.analysis"],
    workflows: ["flow.surface.curvatureAnalysis"],
    journeys: ["journey.catenoid.study"],
    "runtime-providers": ["runtime.math3d-js"],
    metrics: curvatureMetricIds,
  },
};
const parametricCurvatureOperation = SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(
  "surface.curvature.parametric")!;
const parameterRangeSchema: DiscoveryJsonSchema = { type: "object", additionalProperties: false,
  properties: { min: { type: "number" }, max: { type: "number" },
    periodic: { type: "boolean" } }, required: ["min", "max"] };
const parametricCurvatureDescriptor: ScientificOperationDescriptor = {
  ...parametricCurvatureOperation, kind: "scientific-operations", status: "registered",
  title: "Compute parametric Surface curvature",
  description: "Sample a serializable parametric Surface using adaptive numerical derivatives; compare against a matching exact preset when one is supplied.",
  module: "surface", category: "differential-geometry", schemaCompleteness: "complete",
  scientificReference: {
    domain: "Differential geometry",
    reviewStatus: "reviewed",
    formulaLatex: "\\mathbf{X}(u,v)=(x(u,v),y(u,v),z(u,v))",
    theory: "The parameterization defines tangent directions and a surface normal. Numerical derivatives of the first and second fundamental forms yield Gaussian, mean, and principal curvatures at sampled domain points.",
    method: "Adaptive numerical derivatives are evaluated over the requested u/v grid. Finite values and domain coverage are reported with the field.",
    limitations: [
      "The input must be a serializable parametric definition with finite, ordered parameter bounds.",
      "A reference comparison runs only for a matching exact preset, including formula, domain, units, and orientation; otherwise reference status is unavailable.",
      "The reported checks do not establish scientific validation over arbitrary expressions or domains.",
    ],
  },
  inputSchema: { type: "object", additionalProperties: false,
    properties: { surface: { type: "object", additionalProperties: false, properties: {
      kind: { type: "string", enum: ["parametric"] },
      expressions: { type: "object", additionalProperties: false,
        properties: { x: { type: "string" }, y: { type: "string" }, z: { type: "string" } },
        required: ["x", "y", "z"] },
      domain: { type: "object", additionalProperties: false,
        properties: { u: parameterRangeSchema, v: parameterRangeSchema }, required: ["u", "v"] },
      lengthUnit: { type: "string" }, orientationSign: { type: "integer", enum: [-1, 1] },
      referencePresetId: { type: "string" },
    }, required: ["kind", "expressions", "domain"] } }, required: ["surface"] },
  parameterSchema: { type: "object", additionalProperties: false, properties: {
    resolutionU: { type: "integer", minimum: 2, maximum: 256, default: 128 },
    resolutionV: { type: "integer", minimum: 2, maximum: 256, default: 128 },
    absoluteTolerance: { type: "number", minimum: 0, default: 0.001 },
    relativeTolerance: { type: "number", minimum: 0, default: 0.01 },
  } },
  outputSchema: { type: "object", additionalProperties: false, properties: {
    field: curvatureOutputSchema,
    validation: { type: "object", additionalProperties: false, properties: {
      finiteValues: { type: "boolean" }, domainCoverage: { type: "number", minimum: 0, maximum: 1 },
      referenceStatus: { type: "string", enum: ["passed", "failed", "unavailable"] },
      referenceRmse: numericValue, referenceMaximumAbsoluteError: numericValue,
      referenceComparedCount: { type: "integer", minimum: 0 },
    }, required: ["finiteValues", "domainCoverage", "referenceStatus", "referenceRmse",
      "referenceMaximumAbsoluteError", "referenceComparedCount"] },
  }, required: ["field", "validation"] },
  supportedMethods: ["surface.curvature.parametric-numerical"],
  requiredCapabilities: parametricCurvatureOperation.capabilityIds,
  visualizationIds: ["view.scalarField", "view.histogram"],
  validatorIds: ["validation.finite-values", "validation.domain-coverage",
    "validation.referenceTolerance"],
  headlessSupported: true, cancellable: false, cacheable: true, deterministic: true,
  references: {
    "computational-methods": ["surface.curvature.parametric-numerical"],
    "scientific-features": ["surface.gaussianCurvature"],
    visualizations: ["view.scalarField", "view.histogram"],
    validators: ["validation.finite-values", "validation.domain-coverage",
      "validation.referenceTolerance"],
    "ui-routes": ["workspace.surfaces.analysis"],
    workflows: ["flow.surface.curvatureAnalysis"],
    "runtime-providers": ["runtime.math3d-js"],
    metrics: ["metric.rmse"],
  },
};
const analyticCurvatureOperation = SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(
  "surface.curvature.analytic-reference")!;
const analyticCurvatureDescriptor: ScientificOperationDescriptor = {
  ...analyticCurvatureOperation, kind: "scientific-operations", status: "registered",
  title: "Sample analytic Surface curvature reference",
  description: "Sample an exact derivative Surface preset to produce a curvature reference field.",
  module: "surface", category: "differential-geometry", schemaCompleteness: "complete",
  scientificReference: { domain: "Differential geometry", reviewStatus: "reviewed",
    formulaLatex: "K=\\frac{LN-M^2}{EG-F^2}",
    theory: "An exact preset provides analytic first and second derivatives for curvature reference sampling.",
    method: "The registered exact Surface preset is sampled on a bounded parameter grid using its analytic derivatives.",
    limitations: ["Only registered exact presets are accepted; arbitrary expression input is outside this operation.",
      "A reference field can validate a matching numerical source but does not itself establish that source identity."],
  },
  inputSchema: { type: "object", additionalProperties: false,
    properties: { presetId: { type: "string" } }, required: ["presetId"] },
  parameterSchema: { type: "object", additionalProperties: false,
    properties: { resolutionU: { type: "integer", minimum: 2, maximum: 256, default: 17 },
      resolutionV: { type: "integer", minimum: 2, maximum: 256, default: 17 } } },
  outputSchema: curvatureOutputSchema,
  supportedMethods: ["surface.curvature.exact-analytic"],
  requiredCapabilities: analyticCurvatureOperation.capabilityIds,
  visualizationIds: ["view.scalarField", "view.histogram"],
  validatorIds: ["validation.finite-values", "validation.domain-coverage",
    "validation.referenceTolerance"],
  headlessSupported: true, cancellable: false, cacheable: true, deterministic: true,
  references: {
    "computational-methods": ["surface.curvature.exact-analytic"],
    visualizations: ["view.scalarField", "view.histogram"],
    validators: ["validation.finite-values", "validation.domain-coverage",
      "validation.referenceTolerance"],
    "runtime-providers": ["runtime.math3d-js"],
  },
};

const meshArray: DiscoveryJsonSchema = { type: "array", items: numericValue };
const meshIndexArray: DiscoveryJsonSchema = { type: "array", items: { type: "integer", minimum: 0 } };
const meshSchema: DiscoveryJsonSchema = { type: "object", properties: {
  positions: meshArray, indices: meshIndexArray, normals: meshArray,
}, required: ["positions"] };
const meshNormalsOperation = SCIENTIFIC_CAPABILITY_REGISTRY.getOperation("mesh.normals.compute")!;
const meshNormalsDescriptor: ScientificOperationDescriptor = {
  ...meshNormalsOperation, kind: "scientific-operations", status: "registered",
  title: "Compute Mesh vertex normals",
  description: "Compute area-weighted vertex normals from triangle positions and indices.",
  module: "mesh", category: "mesh-analysis", schemaCompleteness: "complete",
  scientificReference: { domain: "Discrete geometry", reviewStatus: "reviewed",
    formulaLatex: "\\mathbf n_i=\\operatorname{normalize}\\!\\left(\\sum_{f\\ni i}\\mathbf A_f\\right)",
    theory: "A vertex normal summarizes incident triangle orientations, weighted by their oriented area vectors.",
    method: "The operation accumulates triangle cross products at indexed vertices and normalizes the sums.",
    limitations: ["Degenerate triangles and inconsistent winding can make a vertex normal unreliable.",
      "The result is a discrete rendering normal, not an analytic Surface normal."],
  },
  inputSchema: { type: "object", properties: { mesh: meshSchema }, required: ["mesh"],
    additionalProperties: false },
  parameterSchema: { type: "object", additionalProperties: false },
  outputSchema: { ...meshSchema, required: ["positions", "normals"] },
  supportedMethods: ["mesh.normals.area-weighted"],
  requiredCapabilities: meshNormalsOperation.capabilityIds,
  visualizationIds: ["view.meshNormals"], validatorIds: ["validation.mesh-index-bounds"],
  headlessSupported: true, cancellable: false, cacheable: true, deterministic: true,
  references: {
    "computational-methods": ["mesh.normals.area-weighted"],
    visualizations: ["view.meshNormals"], validators: ["validation.mesh-index-bounds"],
    "ui-routes": ["workspace.mesh.analysis"], "runtime-providers": ["runtime.math3d-js"],
  },
};

export function validateDiscoveryJsonValue(schema: DiscoveryJsonSchema, value: unknown): boolean {
  if (schema.anyOf) return schema.anyOf.some(choice => validateDiscoveryJsonValue(choice, value));
  if (schema.enum && !schema.enum.includes(value as string | number | boolean | null)) return false;
  if (schema.type === "null") return value === null;
  if (schema.type === "string") return typeof value === "string";
  if (schema.type === "boolean") return typeof value === "boolean";
  if (schema.type === "number" || schema.type === "integer")
    return typeof value === "number" && Number.isFinite(value) &&
      (schema.type !== "integer" || Number.isInteger(value)) &&
      (schema.minimum === undefined || value >= schema.minimum) &&
      (schema.maximum === undefined || value <= schema.maximum);
  if (schema.type === "array") return Array.isArray(value) &&
    (schema.minItems === undefined || value.length >= schema.minItems) &&
    (schema.maxItems === undefined || value.length <= schema.maxItems) &&
    (!schema.items || value.every(item => validateDiscoveryJsonValue(schema.items!, item)));
  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    if (schema.required?.some(key => !(key in record))) return false;
    return Object.entries(record).every(([key, item]) => {
      const property = schema.properties?.[key];
      return property ? validateDiscoveryJsonValue(property, item) : schema.additionalProperties !== false;
    });
  }
  return false;
}

const canonicalWorkerDescriptors: ScientificOperationDescriptor[] = MATH3D_WORKER_OPERATION_REGISTRY
  .filter(worker => worker.id !== "mesh.normals.compute").map(worker => {
  const operation = SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(worker.id)!;
  return {
    ...operation, kind: "scientific-operations", status: "registered", title: worker.title,
    description: `${worker.title} through the canonical ${worker.canonicalOwner} worker operation.`,
    module: scientificModuleForWorkerOperation(worker), category: "canonical-worker-operation",
    inputSchema: { type: "object", description: "Validated canonical WorkerRequest; operation-specific schema is pending." },
    parameterSchema: { type: "object", description: "Parameters are defined by the canonical worker request." },
    outputSchema: { type: "object", description: "Canonical WorkerResponse; operation-specific schema is pending." },
    supportedMethods: [], requiredCapabilities: operation.capabilityIds,
    visualizationIds: [], validatorIds: [],
    headlessSupported: worker.environments.includes("server"), cancellable: false,
    cacheable: false, deterministic: false, schemaCompleteness: "partial", references: {},
  };
});

export const MATH3D_PLATFORM_DISCOVERY = createPlatformDiscovery([
  surfaceCurvatureDescriptor, parametricCurvatureDescriptor, analyticCurvatureDescriptor, meshNormalsDescriptor,
  ...GRAPH2D_PLATFORM_FUNCTIONS,
    ...MODULE_SCIENTIFIC_OPERATIONS.map(spec => {
      const operation = SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(spec.id)!;
      const domains: Record<ScientificModule, string> = {
        graph2d: "Analysis and 2D graphing", graph3d: "Multivariable analysis",
        curve: "Differential geometry of curves", surface: "Differential geometry of surfaces",
        mesh: "Discrete geometry", geometry: "Euclidean geometry", volume: "Volume analysis",
        topology: "Algebraic and combinatorial topology", cas: "Computer algebra",
        "number-theory": "Number theory", complex: "Complex analysis",
        field: "Vector calculus", quantum: "Finite-dimensional quantum mechanics",
      };
      return { ...operation, kind: "scientific-operations" as const, status: "registered" as const,
        title: spec.title, description: spec.description, module: spec.module,
        category: "reference-operation", schemaCompleteness: "complete" as const,
        inputSchema: spec.inputSchema, parameterSchema: moduleScientificOperationParameterSchema,
        outputSchema: spec.outputSchema, supportedMethods: [],
        scientificReference: REVIEWED_SCIENTIFIC_REFERENCE_NOTES[spec.id] ?? {
          domain: domains[spec.module], reviewStatus: "bounded-summary" as const,
          theory: spec.description,
          method: `The registered ${spec.method} implementation evaluates the stated bounded case using the input contract shown here.`,
          limitations: [
            `This contract covers the stated ${spec.title.toLowerCase()} case; it does not establish a general ${spec.capability.replaceAll("-", " ")} solver.`,
            "Only inputs satisfying the registered schema and implementation checks are accepted.",
            "A known-result execution test is recorded; independent domain-wide reference, tolerance, and benchmark evidence is pending.",
          ] },
        requiredCapabilities: operation.capabilityIds, visualizationIds: [],
        validatorIds: ["validation.finite-values"], headlessSupported: true,
        cancellable: false, cacheable: true, deterministic: true,
        references: { validators: ["validation.finite-values"],
          metrics: moduleOperationMetricIds(spec),
          "runtime-providers": ["runtime.math3d-js"] },
      } satisfies ScientificOperationDescriptor;
    }),
  ...canonicalWorkerDescriptors,
  { kind: "constructors", id: "surface.create.parametric", version: "1.0.0",
    title: "Create parametric Surface", description: "Create a Surface from parametric expressions and a domain.",
    status: "registered", module: "surface", inputType: "ParametricSurfaceDefinition",
    outputObjectType: "SurfaceDocument", workspaceFeatureId: "surface.create.parametric",
    references: { "scientific-operations": ["surface.curvature.parametric"] },
  } satisfies ConstructorDescriptor,
  { kind: "commands", id: "surface.edit", version: "1.0.0",
    title: "Edit saved Surface", description: "Open a saved Surface for definition editing.",
    status: "registered", module: "surface", contextType: "SavedSurfaceDocument",
    effect: "open-definition-editor", workspaceFeatureId: "surface.edit",
    references: { constructors: ["surface.create.parametric"] },
  } satisfies CommandDescriptor,
  { kind: "visualizations", id: "surface.view", version: "1.0.0",
    title: "Surface viewport and layers", description: "Display a Surface and supported analysis layers.",
    status: "registered", module: "surface", subjectTypes: ["SurfaceDocument", "SurfaceCurvatureField"],
    workspaceFeatureId: "surface.view",
    references: { "scientific-operations": ["surface.curvature.compute"] },
  } satisfies VisualizationDescriptor,
  { kind: "validators", id: "validation.curvature.reference", version: "1.0.0",
    title: "Curvature reference comparison",
    description: "Compare a candidate curvature field with a matching analytic reference and tolerance.",
    status: "registered", module: "surface", subjectTypes: ["SurfaceCurvatureField", "AnalyticReference"],
    reportType: "CurvatureReferenceComparison", implementationId: "math3d.surface.curvature.reference-compare",
    references: { "scientific-operations": ["surface.curvature.analytic-reference"] },
  } satisfies ValidatorDescriptor,
  { kind: "exporters", id: "surface.export", version: "1.0.0",
    title: "Export Surface evidence", description: "Export supported Surface evidence as JSON or CSV.",
    status: "registered", module: "surface", artifactTypes: ["SurfaceCurvatureEvidence"],
    formatIds: ["json", "csv"], workspaceFeatureId: "surface.export",
    references: { "scientific-operations": ["surface.curvature.compute"], visualizations: ["surface.view"] },
  } satisfies ExporterDescriptor,
  { kind: "constructors", id: "geometry.create", version: "1.0.0",
    title: "Create Geometry", description: "Create procedural objects and constructions in Geometry.",
    status: "registered", module: "geometry", inputType: "GeometryConstructionRequest",
    outputObjectType: "GeometrySceneObject", workspaceFeatureId: "geometry.create", references: {},
  } satisfies ConstructorDescriptor,
  { kind: "constructors", id: "geometry.construction-lab", version: "1.0.0",
    title: "Construction Lab", description: "Build a dependency-based construction scene.",
    status: "registered", module: "geometry", inputType: "ConstructionLabState",
    outputObjectType: "GeometryScene", workspaceFeatureId: "geometry.construction-lab", references: {},
  } satisfies ConstructorDescriptor,
  { kind: "constructors", id: "geometry.scratch", version: "1.0.0",
    title: "Geometry Scratch editor", description: "Author and publish a construction draft to the scene.",
    status: "registered", module: "geometry", inputType: "ConstructionLabDraft",
    outputObjectType: "GeometrySceneObject", workspaceFeatureId: "geometry.scratch", references: {},
  } satisfies ConstructorDescriptor,
  { kind: "constructors", id: "geometry.workbook", version: "1.0.0",
    title: "Geometry Workbook scene", description: "Author and publish a workbook construction scene.",
    status: "registered", module: "geometry", inputType: "GeometryWorkbookScene",
    outputObjectType: "GeometrySceneObject", workspaceFeatureId: "geometry.workbook", references: {},
  } satisfies ConstructorDescriptor,
  { kind: "constructors", id: "geometry.derived-products", version: "1.0.0",
    title: "Derived Geometry products", description: "Generate a versioned product from a Geometry source.",
    status: "registered", module: "geometry", inputType: "GeometrySourceRevision",
    outputObjectType: "GeometryDerivedProduct", workspaceFeatureId: "geometry.derived-products", references: {},
  } satisfies ConstructorDescriptor,
  { kind: "commands", id: "geometry.edit", version: "1.0.0",
    title: "Transform and constrain Geometry", description: "Edit a selected Geometry object or semantic entity.",
    status: "registered", module: "geometry", contextType: "GeometrySelection",
    effect: "update-geometry-revision", workspaceFeatureId: "geometry.edit", references: {},
  } satisfies CommandDescriptor,
  { kind: "commands", id: "geometry.scene-script", version: "1.0.0",
    title: "Geometry Scene Script", description: "Preview and transactionally apply a Geometry scene script.",
    status: "registered", module: "geometry", contextType: "GeometryScene",
    effect: "apply-validated-scene-script", workspaceFeatureId: "geometry.scene-script", references: {},
  } satisfies CommandDescriptor,
  { kind: "commands", id: "geometry.semantic-navigation", version: "1.0.0",
    title: "Navigate semantic Geometry", description: "Select connected, source and derived semantic entities.",
    status: "registered", module: "geometry", contextType: "GeometrySemanticSelection",
    effect: "change-selection", workspaceFeatureId: "geometry.semantic-navigation", references: {},
  } satisfies CommandDescriptor,
  { kind: "commands", id: "geometry.picking", version: "1.0.0",
    title: "Pick Geometry entities", description: "Choose object, face, edge or vertex selection in the viewer.",
    status: "registered", module: "geometry", contextType: "GeometryViewport",
    effect: "change-semantic-selection", workspaceFeatureId: "geometry.picking", references: {},
  } satisfies CommandDescriptor,
  { kind: "commands", id: "geometry.impact-triage", version: "1.0.0",
    title: "Impact Triage", description: "Review affected results and regenerate supported stale results one at a time.",
    status: "registered", module: "geometry", contextType: "GeometryLineageSource",
    effect: "preview-and-regenerate-stale-results", workspaceFeatureId: "geometry.impact-triage",
    references: { visualizations: ["geometry.lineage-atlas"] },
  } satisfies CommandDescriptor,
  { kind: "commands", id: "geometry.mesh-handoff", version: "1.0.0",
    title: "Geometry to Mesh handoff", description: "Create and inspect a saved Geometry to Mesh relation.",
    status: "registered", module: "geometry", contextType: "GeometrySceneObject",
    effect: "save-mesh-relation", workspaceFeatureId: "geometry.mesh-handoff", references: {},
  } satisfies CommandDescriptor,
  ...["report-queue", "report-views", "object-curvature", "report-comparison", "evidence-layers", "evidence-quality", "construction-analysis", "evidence-resolution", "geometry-studies"].map(id => ({
    kind: "commands" as const, id: `geometry.${id}`, version: "1.0.0", title: id.replaceAll("-", " "),
    description: "Geometry Report scene analysis and revision evidence workflow.", status: "registered" as const,
    module: "geometry" as const, contextType: "GeometryReport", effect: "compute-or-inspect-report-evidence",
    workspaceFeatureId: `geometry.${id}`, references: { visualizations: ["geometry.view"] },
  } satisfies CommandDescriptor)),
  { kind: "visualizations", id: "geometry.view", version: "1.0.0",
    title: "Geometry viewer", description: "Show Geometry objects, selections and overlays.",
    status: "registered", module: "geometry", subjectTypes: ["GeometrySceneObject", "GeometrySelection"],
    workspaceFeatureId: "geometry.view", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.gallery.objects", version: "1.0.0",
    title: "Geometry Object Gallery", description: "Browse and preview editable Geometry object recipes.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryGalleryRecipe"],
    workspaceFeatureId: "geometry.gallery.objects", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.gallery.scenes", version: "1.0.0",
    title: "Geometry Scene Gallery", description: "Browse and replay prepared Geometry scenes.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryScenePreset"],
    workspaceFeatureId: "geometry.gallery.scenes", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.demos", version: "1.0.0",
    title: "Geometry demonstration preview", description: "Display a replayable Geometry demonstration.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryDemonstration"],
    workspaceFeatureId: "geometry.demos", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.scene-tree", version: "1.0.0",
    title: "Geometry scene tree", description: "Show grouped or flat scene contents and object actions.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryScene"],
    workspaceFeatureId: "geometry.scene-tree", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.dependencies", version: "1.0.0",
    title: "Geometry dependency overlay", description: "Show construction dependencies over the viewer.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryDependencyGraph"],
    workspaceFeatureId: "geometry.dependencies", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.lineage-atlas", version: "1.0.0",
    title: "Construction and Lineage Atlas", description: "Map sources, operations, results, revisions and Mesh handoffs.",
    status: "registered", module: "geometry", subjectTypes: ["GeometrySceneLineage"],
    workspaceFeatureId: "geometry.lineage-atlas", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.journey", version: "2.0.0",
    title: "Geometry Journey", description: "Compact task navigation, object-bound guided studies, action completion, contextual recommendations and Project-saved repeatable sequences.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryScene", "GeometryObject"],
    workspaceFeatureId: "geometry.journey", references: { visualizations: ["geometry.lineage-atlas"] },
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.metadata-lineage", version: "1.0.0",
    title: "Geometry metadata and lineage", description: "Inspect source revisions and result provenance.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryObjectMetadata"],
    workspaceFeatureId: "geometry.metadata-lineage", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.history", version: "1.0.0",
    title: "Geometry revision history", description: "Inspect recorded object edits and source revisions.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryObjectRevision"],
    workspaceFeatureId: "geometry.history", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "visualizations", id: "geometry.claims", version: "1.0.0",
    title: "Construction claims", description: "Inspect claims and scripts recorded with a construction.",
    status: "registered", module: "geometry", subjectTypes: ["GeometryConstructionClaims"],
    workspaceFeatureId: "geometry.claims", references: {},
  } satisfies VisualizationDescriptor,
  { kind: "exporters", id: "geometry.export", version: "1.0.0",
    title: "Export Geometry scene", description: "Export supported visible scene meshes as GLB.",
    status: "registered", module: "geometry", artifactTypes: ["GeometrySceneMesh"],
    formatIds: ["glb"], workspaceFeatureId: "geometry.export",
    references: { visualizations: ["geometry.view"] },
  } satisfies ExporterDescriptor,
  { kind: "exporters", id: "geometry.report-export", version: "1.0.0",
    title: "Publish Geometry report", description: "Save a versioned report snapshot or export qualified Geometry evidence.",
    status: "registered", module: "geometry", artifactTypes: ["GeometryReport"],
    formatIds: ["json", "csv", "print"], workspaceFeatureId: "geometry.report-export",
    references: { visualizations: ["geometry.view", "geometry.lineage-atlas"] },
  } satisfies ExporterDescriptor,
  entry("mathematical-objects", "surface.catenoid", "Catenoid"),
  entry("mathematical-objects", "curve.helix", "Helix"),
  entry("computational-methods", "surface.curvature.sampled-numerical", "Sampled numerical curvature"),
  entry("computational-methods", "surface.curvature.parametric-numerical", "Parametric numerical curvature"),
  entry("computational-methods", "surface.curvature.exact-analytic", "Exact analytic curvature"),
  entry("computational-methods", "mesh.curvature.angleDefect", "Angle defect curvature"),
  entry("computational-methods", "mesh.normals.area-weighted", "Area weighted vertex normals"),
  entry("scientific-features", "surface.gaussianCurvature", "Gaussian curvature"),
  entry("visualizations", "view.scalarField", "Scalar field"),
  entry("visualizations", "view.histogram", "Histogram"),
  entry("visualizations", "view.meshNormals", "Mesh vertex normals"),
  entry("ui-routes", "workspace.surfaces.analysis", "Surface analysis"),
  entry("ui-routes", "workspace.mesh.analysis", "Mesh analysis"),
  entry("commands", "project.save", "Save Project"),
  entry("commands", "viewer.fit", "Fit viewer"),
  entry("metrics", "metric.rmse", "Root mean square error"),
  entry("metrics", "metric.peakMemory", "Peak memory"),
  ...curvatureMetricIds.map(id => registeredEntry("metrics", id,
    id.replace(/^metric\./, "").replaceAll(".", " "))),
  ...MODULE_SCIENTIFIC_OPERATIONS.flatMap(spec => moduleOperationMetricIds(spec).map(id =>
    registeredEntry("metrics", id, `${spec.title}: ${id.slice(`metric.${spec.id}.`.length)}`))),
  entry("validators", "validation.finite-values", "Finite values"),
  entry("validators", "validation.domain-coverage", "Domain coverage"),
  entry("validators", "validation.mesh-index-bounds", "Mesh index bounds"),
  entry("validators", "validation.referenceTolerance", "Reference tolerance"),
  entry("workflows", "flow.surface.curvatureAnalysis", "Surface curvature analysis"),
  entry("journeys", "journey.catenoid.study", "Catenoid evidence Study"),
  entry("runtime-providers", "runtime.math3d-js", "Math3D JavaScript"),
  entry("runtime-providers", "runtime.sage", "SageMath"),
  entry("runtime-providers", "runtime.vtk", "VTK"),
  entry("exporters", "export.csv", "CSV"),
  entry("exporters", "export.vtp", "VTP"),
]);

export function resolveScientificOperationAvailability(id: string, host: ScientificOperationHost): Readonly<{
  available: boolean; descriptor: ScientificOperationDescriptor | null; reason: string | null;
}> {
  const entry = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", id);
  if (!entry) return { available: false, descriptor: null, reason: "Operation is not registered." };
  const descriptor = entry as ScientificOperationDescriptor;
  if (descriptor.status !== "registered")
    return { available: false, descriptor, reason: "Operation has no registered implementation." };
  if (descriptor.schemaCompleteness !== "complete")
    return { available: false, descriptor, reason: "Operation-specific contract is incomplete." };
  if (!descriptor.environments.includes(host.environment))
    return { available: false, descriptor, reason: `Operation does not support ${host.environment}.` };
  if (!host.implementations.includes(descriptor.implementationId))
    return { available: false, descriptor, reason: "Implementation is not available on this host." };
  return { available: true, descriptor, reason: null };
}

export function listAvailableScientificOperations(host: ScientificOperationHost): readonly ScientificOperationDescriptor[] {
  return Object.freeze(MATH3D_PLATFORM_DISCOVERY.list("scientific-operations")
    .filter((entry): entry is ScientificOperationDescriptor => entry.kind === "scientific-operations" &&
      resolveScientificOperationAvailability(entry.id, host).available));
}
