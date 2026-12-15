/** Read-only navigation projection; neither execution registry nor runtime availability. */
import { SCIENTIFIC_CAPABILITY_REGISTRY, SCIENTIFIC_CAPABILITY_SCHEMA_VERSION,
  SCIENTIFIC_MODULES, type ScientificCapability, type ScientificModule, type ScientificOperation } from "./scientificCapabilityRegistry";
import { MATH3D_WORKER_OPERATION_REGISTRY } from "./workerOperationRegistry";
import { ADDITIONAL_ARCHITECTURE_NATIVE_SOURCES } from "./architectureNativeSourceCatalog";
import { MATHEMATICAL_INTRINSIC_OPERATORS } from "./mathematicalIntrinsicDifferential";

export const ARCHITECTURE_EXPLORER_VERSION = 1 as const;
export type ArchitectureNodeId = "applications" | "workbenches" | "application-kernel" |
  "mathematical-kernel" | "broker" | "native" | "sage" | "wolfram" | "python" | "cgal-vtk" | "results";
export type ArchitectureNode = Readonly<{
  id: ArchitectureNodeId; title: string; subtitle: string; description: string;
  row: number; sourceReferences: readonly string[];
}>;
export type ArchitectureEdge = Readonly<{ from: ArchitectureNodeId; to: ArchitectureNodeId;
  kind: "conceptual-flow" }>;
const node = (id: ArchitectureNodeId, title: string, subtitle: string, description: string,
  row: number, sourceReferences: readonly string[] = []): ArchitectureNode =>
  Object.freeze({ id, title, subtitle, description, row, sourceReferences });
export const ARCHITECTURE_NODES: readonly ArchitectureNode[] = Object.freeze([
  node("applications", "Math3D Applications", "Desktop · Web · Android · CLI · Scientific API",
    "Conceptual client layer. Actual feature coverage depends on the client and platform.", 0),
  node("workbenches", "Scientific Workbenches", "Graph · Algebra · Geometry · Surfaces · Topology · Quantum · more",
    "Scientific domains and workbench capabilities. Includes Number Theory, Complex Analysis and Workbook.", 1),
  node("application-kernel", "Application Kernel", "Documents · Jobs · Transactions · Provenance",
    "Commands, documents, dependencies, history and replay; distinct from mathematical evaluation.", 2,
    ["packages/kernel/src/inMemoryDocumentKernel.ts", "packages/kernel/src/dependencyGraph.ts", "packages/kernel/src/scientificJobService.ts"]),
  node("mathematical-kernel", "Mathematical Kernel", "AST · Types · Symbolic · Numerical · Geometry",
    "Explore registered scientific intent and selected native mathematical source declarations; this is not a claim that all operations execute in the native kernel.", 2,
    ["packages/core/src/mathematicalAst.ts", "packages/core/src/mathematicalTypes.ts", "packages/core/src/mathematicalAssumptions.ts"]),
  node("broker", "Scientific Execution Broker", "Discovery · Routing · Limits · Verification",
    "Execution policy and provider selection. Inspection does not perform discovery or execute a job.", 3,
    ["packages/kernel/src/scientificExecutionBroker.ts"]),
  node("native", "Math3D Native", "Built-in", "Declared Math3D implementations and selected local mathematical APIs.", 4),
  node("sage", "Sage", "CAS", "Operations with declared Sage ownership; runtime availability not probed.", 4),
  node("wolfram", "Wolfram", "CAS", "Optional provider architecture. This catalogue does not establish a Wolfram binding or license.", 4,
    ["packages/core/src/wolframTorusContract.ts"]),
  node("python", "Python", "Scientific", "Conceptual scientific runtime; registered Python-VTK operations appear under CGAL / VTK.", 4),
  node("cgal-vtk", "CGAL / VTK", "Geometry", "Operations declared for native CGAL or Python-VTK ownership; actual provider readiness unknown.", 4),
  node("results", "Mathematical Results", "Expressions · Matrices · Meshes · Visualizations · Evidence",
    "Target result layer. Verification is an observed outcome, not implied by an implementation or test reference.", 5),
]);
const concept = (from: ArchitectureNodeId, to: ArchitectureNodeId): ArchitectureEdge => ({ from, to, kind: "conceptual-flow" });
const providers = ["native", "sage", "wolfram", "python", "cgal-vtk"] as const;
export const ARCHITECTURE_EDGES: readonly ArchitectureEdge[] = Object.freeze([
  concept("applications", "workbenches"),
  concept("workbenches", "application-kernel"), concept("workbenches", "mathematical-kernel"),
  concept("application-kernel", "broker"), concept("mathematical-kernel", "broker"),
  ...providers.map(id => concept("broker", id)),
  ...providers.map(id => concept(id, "results")),
]);
export const ARCHITECTURE_DOMAIN_LABELS: Readonly<Record<ScientificModule, string>> = {
  graph2d: "Graph 2D", graph3d: "Graph 3D", curve: "Curves", surface: "Surfaces",
  mesh: "Mesh", geometry: "Geometry", volume: "Volume", topology: "Topology",
  cas: "Algebra / CAS", "number-theory": "Number Theory", complex: "Complex Analysis",
  field: "Field Explorer", quantum: "Quantum",
};
export const ARCHITECTURE_FAMILY_LABELS: Readonly<Record<string, string>> = {
  "differential-geometry": "Differential geometry",
  "intrinsic-differential-operators": "Intrinsic differential operators",
  "canonical-worker-operation": "Canonical worker operations",
  "reference-operation": "Reference operations", "mesh-analysis": "Mesh analysis",
  unclassified: "Unclassified catalogue",
  "native-expression-foundation": "Native expression foundation",
  "native-symbolic": "Native symbolic mathematics", "native-linear-algebra": "Native linear algebra",
  "native-numerical": "Native numerical algorithms", "native-field-analysis": "Native field analysis",
  "native-surface-geometry": "Native surface geometry",
};
export type NativeSourceReference = Readonly<{
  id: string; title: string; module: ScientificModule; category: string;
  sourcePath: string; symbol: string; testReferences: readonly string[];
  description: string;
}>;
const intrinsicPath = "packages/core/src/mathematicalIntrinsicDifferential.ts";
const intrinsicTest = "renderer/src/math/mathematicalIntrinsicDifferential.test.ts";
const intrinsic = (key: Exclude<keyof typeof MATHEMATICAL_INTRINSIC_OPERATORS, "version" | "geodesic">,
  title: string, symbol: string, description: string): NativeSourceReference => ({
  id: MATHEMATICAL_INTRINSIC_OPERATORS[key], title, module: "surface",
  category: "intrinsic-differential-operators", sourcePath: intrinsicPath,
  symbol, description, testReferences: [intrinsicTest],
});
/** Source index of already-declared IDs. No additional broker registrations or promises of executability. */
export const ARCHITECTURE_NATIVE_SOURCES: readonly NativeSourceReference[] = Object.freeze([
  intrinsic("connection", "Christoffel symbols", "computeMathematicalIntrinsicConnection", "Connection coefficients from the differential surface data and qualified metric inverse."),
  intrinsic("gradient", "Intrinsic surface gradient", "prepareMathematicalIntrinsicField", "Scalar gradient in a regular chart, with ambient tangent representation."),
  intrinsic("covariantDerivative", "Covariant derivative", "prepareMathematicalIntrinsicField", "Covariant derivative of a contravariant tangent vector field."),
  intrinsic("divergence", "Intrinsic divergence", "prepareMathematicalIntrinsicField", "Trace of the covariant derivative of a tangent vector field."),
  intrinsic("laplaceBeltrami", "Laplace–Beltrami operator", "prepareMathematicalIntrinsicField", "Trace of the covariant scalar Hessian against the inverse metric (div grad convention)."),
  { id: MATHEMATICAL_INTRINSIC_OPERATORS.geodesic, title: "Surface geodesic", module: "surface",
    category: "intrinsic-differential-operators", sourcePath: "packages/core/src/mathematicalSurfaceGeodesic.ts",
    symbol: "solveMathematicalSurfaceGeodesic", description: "Local chart-based geodesic initial-value solver.",
    testReferences: [intrinsicTest] },
  ...ADDITIONAL_ARCHITECTURE_NATIVE_SOURCES,
]);
export type ArchitectureProviderId = typeof providers[number];
export type ArchitectureCapability = Readonly<{
  id: string; title: string; module: ScientificModule; category: string;
  providerIds: readonly ArchitectureProviderId[];
}> & (Readonly<{ origin: "scientific-registry"; record: ScientificCapability; operations: readonly ScientificOperation[] }> |
  Readonly<{ origin: "native-source"; source: NativeSourceReference }>);
type Registry = Pick<typeof SCIENTIFIC_CAPABILITY_REGISTRY, "capabilities" | "operations">;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const workerOwners = new Map<string, string>(MATH3D_WORKER_OPERATION_REGISTRY.map(x => [x.id, x.canonicalOwner]));
function declaredProvider(op: ScientificOperation): ArchitectureProviderId | null {
  if (op.implementationId.startsWith("math3d.")) return "native";
  if (!op.implementationId.startsWith("worker:")) return null;
  switch (workerOwners.get(op.id)) {
    case "math3d-js": return "native";
    case "sage": return "sage";
    case "native-cgal": case "python-vtk": return "cgal-vtk";
    default: return null;
  }
}
export function createArchitectureProjection(registry: Registry = SCIENTIFIC_CAPABILITY_REGISTRY,
  nativeSources: readonly NativeSourceReference[] = ARCHITECTURE_NATIVE_SOURCES,
  nodes: readonly ArchitectureNode[] = ARCHITECTURE_NODES, edges: readonly ArchitectureEdge[] = ARCHITECTURE_EDGES) {
  const nodeIds = new Set(nodes.map(n => n.id));
  if (nodeIds.size !== nodes.length || edges.some(e => !nodeIds.has(e.from) || !nodeIds.has(e.to) || e.kind !== "conceptual-flow"))
    throw new TypeError("Invalid architecture node or edge reference");
  // Conceptual flow is a DAG; this does not assert runtime dependency direction.
  const visiting = new Set<ArchitectureNodeId>(), visited = new Set<ArchitectureNodeId>();
  const walk = (id: ArchitectureNodeId) => {
    if (visiting.has(id)) throw new TypeError("Cyclic architecture flow");
    if (visited.has(id)) return;
    visiting.add(id);
    for (const edge of edges.filter(e => e.from === id)) walk(edge.to);
    visiting.delete(id); visited.add(id);
  };
  nodes.forEach(n => walk(n.id));
  const ids = new Set<string>();
  const entries: ArchitectureCapability[] = [];
  const add = (entry: ArchitectureCapability) => {
    if (!entry.id || ids.has(entry.id) || !SCIENTIFIC_MODULES.includes(entry.module) || !entry.category)
      throw new TypeError("Invalid or duplicate architecture capability: " + entry.id);
    ids.add(entry.id); entries.push(Object.freeze(entry));
  };
  for (const record of registry.capabilities) {
    const operations = registry.operations.filter(op => op.capabilityIds.includes(record.id)).sort((a,b) => compare(a.id,b.id));
    const providerIds = [...new Set(operations.map(declaredProvider).filter((x): x is ArchitectureProviderId => x !== null))].sort(compare);
    add({ id: record.id, title: record.title, module: record.module, category: record.category,
      origin: "scientific-registry", record, operations, providerIds });
  }
  for (const op of registry.operations) if (op.capabilityIds.some(id => !ids.has(id)))
    throw new TypeError("Unknown architecture operation capability: " + op.id);
  for (const source of nativeSources) add({ id: source.id, title: source.title, module: source.module,
    category: source.category, origin: "native-source", source, providerIds: ["native"] });
  entries.sort((a,b) => compare(a.module,b.module) || compare(a.category,b.category) || compare(a.id,b.id));
  return Object.freeze({ schemaVersion: ARCHITECTURE_EXPLORER_VERSION,
    registrySchemaVersion: SCIENTIFIC_CAPABILITY_SCHEMA_VERSION, nodes, edges, entries: Object.freeze(entries) });
}
export const ARCHITECTURE_PROJECTION = createArchitectureProjection();
export function architectureEntriesForNode(id: ArchitectureNodeId, projection = ARCHITECTURE_PROJECTION) {
  if (id === "mathematical-kernel" || id === "workbenches" || id === "broker")
    return projection.entries.filter(e => id !== "broker" || e.origin === "scientific-registry");
  if (providers.some(p => p === id)) return projection.entries.filter(e => e.providerIds.some(p => p === id));
  return [];
}
