import type { ArchitectureCapability } from "./architectureExplorer";
import { getNativeMathematicalOperation } from "./nativeMathematicalOperationRegistry";
import { MATH3D_WORKER_OPERATION_REGISTRY } from "./workerOperationRegistry";
import { MODULE_SCIENTIFIC_OPERATIONS } from "./moduleScientificOperations";
import { EXTENDED_SCIENTIFIC_OPERATIONS_A } from "./moduleScientificOperationsExtendedA";
import { EXTENDED_SCIENTIFIC_OPERATIONS_B } from "./moduleScientificOperationsExtendedB";

/** This is the source revision inspected for these references, not the current runtime's build identity. */
export const ARCHITECTURE_SOURCE_REFERENCE_REVISION = "f32169469a18852fe89ed3c3fb29e56d85cea503";
export type ArchitectureSourceLink = Readonly<{
  path: string; symbol: string; role: "algorithm" | "binding" | "declaration"; revision: string;
}>;
export type ArchitectureImplementation = Readonly<{
  id: string; operationId: string | null; owner: string; method: string | null;
  environments: readonly string[]; sourceLinks: readonly ArchitectureSourceLink[];
}>;
const link = (path: string, symbol: string, role: ArchitectureSourceLink["role"]): ArchitectureSourceLink =>
  ({path,symbol,role,revision:ARCHITECTURE_SOURCE_REFERENCE_REVISION});
/** Only checked-in source path segments; no absolute paths, URL schemes, dot segments or escapes. */
export function architectureSourceUrl(reference: ArchitectureSourceLink): string | null {
  if(!/^[a-f0-9]{40}$/.test(reference.revision) || !reference.path.split("/").every(part=>
      /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part) && part!=="." && part!=="..")
    || !/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(reference.symbol)) return null;
  return `https://github.com/expert10000/Math3D/blob/${reference.revision}/${reference.path.split("/").map(encodeURIComponent).join("/")}`;
}
const opIds = new Set(MODULE_SCIENTIFIC_OPERATIONS.map(op=>op.id));
const aIds = new Set(EXTENDED_SCIENTIFIC_OPERATIONS_A.map(op=>op.id));
const bIds = new Set(EXTENDED_SCIENTIFIC_OPERATIONS_B.map(op=>op.id));
const audited: Readonly<Record<string, readonly ArchitectureSourceLink[]>> = {
  // These algorithms exist at the pinned historical source reference; the
  // new adapter is not misrepresented as existing at that older revision.
  "math.symbolic.differentiate":[link("packages/core/src/mathematicalDifferentiation.ts","differentiateMathematicalExpression","algorithm")],
  "math.symbolic.simplify":[link("packages/core/src/mathematicalSimplification.ts","simplifyMathematicalExpression","algorithm")],
  "math.numeric.evaluate":[link("packages/core/src/mathematicalNumericEvaluator.ts","evaluateMathematicalNumericExpression","algorithm")],
  "surface.curvature.compute":[link("renderer/src/surfaceAnalysis/surfaceCurvatureOperation.ts","surfaceCurvatureOperation","binding")],
  "surface.curvature.parametric":[link("renderer/src/surfaceAnalysis/parametricCurvatureOperation.ts","parametricSurfaceCurvatureOperation","binding")],
  "surface.curvature.analytic-reference":[link("renderer/src/surfaceAnalysis/analyticCurvatureOperation.ts","analyticSurfaceCurvatureOperation","binding")],
  "mesh.normals.compute":[link("renderer/src/mesh/meshOps.ts","meshVertexNormalsOperation","binding")],
  "mesh.analyze.differential":[link("renderer/src/mesh/meshDifferentialScientificJob.ts","MeshDifferentialScientificJob","binding")],
  "volume.contour":[link("renderer/src/volume/volumeScientificJob.ts","VolumeIsosurfaceScientificJob","binding")],
  "curve.analyze":[link("renderer/src/curveAnalysis/curveScientificJob.ts","CurveScientificJob","binding")],
};
export function architectureImplementations(capability: ArchitectureCapability): readonly ArchitectureImplementation[] {
  if(capability.origin==="native-source") return [{
    id: `source:${capability.source.sourcePath}#${capability.source.symbol}`, operationId:null,
    owner:"math3d-js", method:null, environments:[],
    sourceLinks:[link(capability.source.sourcePath,capability.source.symbol,"algorithm")],
  }];
  return capability.operations.map(operation=>{
    const worker=MATH3D_WORKER_OPERATION_REGISTRY.find(item=>item.id===operation.id);
    const moduleOp=opIds.has(operation.id);
    const refs: ArchitectureSourceLink[] = [...(audited[operation.id]??[])];
    if(moduleOp) {
      refs.push(link("packages/core/src/moduleScientificOperations.ts","moduleScientificOperationBindings","binding"));
      refs.push(aIds.has(operation.id)
        ?link("packages/core/src/moduleScientificOperationsExtendedA.ts","EXTENDED_SCIENTIFIC_OPERATIONS_A","algorithm")
        :bIds.has(operation.id)
          ?link("packages/core/src/moduleScientificOperationsExtendedB.ts","EXTENDED_SCIENTIFIC_OPERATIONS_B","algorithm")
          :link("packages/core/src/moduleScientificOperations.ts","MODULE_SCIENTIFIC_OPERATIONS","algorithm"));
    }
    if(worker&&!getNativeMathematicalOperation(operation.id)) refs.push(link("packages/core/src/workerOperationRegistry.ts","MATH3D_WORKER_OPERATION_REGISTRY","declaration"));
    if(worker?.canonicalOwner==="sage") refs.push(link("renderer/src/services/sageOperationExecution.ts","SageExecutionRegistry","binding"));
    return {id:operation.implementationId,operationId:operation.id,
      owner:worker?.canonicalOwner??(operation.implementationId.startsWith("math3d.")?"math3d-js":"unmapped"),
      method:operation.method,environments:operation.environments,sourceLinks:refs};
  });
}
