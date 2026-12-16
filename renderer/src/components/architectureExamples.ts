import { MATH3D_PLATFORM_DISCOVERY, preflightScientificWorkflow, createScientificWorkflowDocument,
  createScientificWorkflowStoredRun, createScientificExperiment, createScientificRunEvidence,
  type ScientificOperationDescriptor, type ScientificWorkflowRun, type ScientificWorkflowStep } from "@math3d/core";
import { SCIENTIFIC_OPERATION_BINDINGS } from "../scientificOperationBindings";
import { saveScientificWorkflowDocument, saveScientificWorkflowRun, saveScientificExperiment, saveScientificRunEvidence } from "../scientificWorkflowStorage";
import { ARCHITECTURE_BUILD_REVISION, architectureEvidenceSource, compareArchitectureReference } from "./architectureEvidence";

export type ArchitectureExample = Readonly<{
  id:string; version:1; title:string; operationId:string; input:unknown; parameters:unknown;
  assumptions:string; reference:string; expected:unknown; fields?:readonly string[];
  tolerance:number; units:string; provider:"native-workflow";
}>;
const native = (example:Omit<ArchitectureExample,"version"|"provider">):ArchitectureExample =>
  ({...example,version:1,provider:"native-workflow"});
export const ARCHITECTURE_EXAMPLES:readonly ArchitectureExample[]=[
  native({id:"quadratic-roots",title:"Roots of x² − 1",operationId:"graph2d.roots.quadratic",
    input:{a:1,b:0,c:-1},parameters:{},assumptions:"Real, distinct roots; coefficients exact.",reference:"(x−1)(x+1)=0; discriminant 4.",
    expected:{roots:[-1,1],discriminant:4},tolerance:0,units:"dimensionless"}),
  native({id:"euclidean-distance",title:"3–4–5 distance",operationId:"geometry.distance.euclidean",
    input:{first:[0,0,0],second:[0,3,4]},parameters:{},assumptions:"Euclidean 3D coordinates in one scene length unit.",reference:"√(3²+4²)=5.",
    expected:{distance:5},tolerance:1e-12,units:"scene-unit"}),
  native({id:"polynomial-derivative",title:"Derivative of 1 + 2x + 3x²",operationId:"cas.differentiate.polynomial",
    input:{coefficients:[1,2,3]},parameters:{},assumptions:"Integer coefficients in ascending order.",reference:"Derivative is 2+6x.",
    expected:{coefficients:[2,6]},tolerance:0,units:"dimensionless"}),
  native({id:"modular-inverse",title:"Inverse of 3 modulo 11",operationId:"number-theory.modular-inverse.compute",
    input:{value:3,modulus:11},parameters:{},assumptions:"Integer arithmetic; coprime inputs.",reference:"3×4=12≡1 mod 11.",
    expected:{gcd:1,inverse:4},tolerance:0,units:"dimensionless"}),
  native({id:"tetrahedron-euler",title:"Euler characteristic of tetrahedron boundary",operationId:"topology.euler.triangle-mesh",
    input:{vertexCount:4,faces:[[0,1,2],[0,1,3],[0,2,3],[1,2,3]]},parameters:{},assumptions:"Closed simplicial tetrahedron boundary.",reference:"V−E+F=4−6+4=2.",
    expected:{vertices:4,edges:6,faces:4,eulerCharacteristic:2},tolerance:0,units:"dimensionless"}),
  native({id:"plane-gaussian",title:"Gaussian curvature of a plane",operationId:"surface.curvature.analytic-reference",
    input:{presetId:"plane"},parameters:{resolutionU:3,resolutionV:3},assumptions:"Regular exact plane; all 9 grid points valid.",reference:"Gaussian curvature K=0 everywhere; verify all samples.",
    fields:["sampleCount","validityMask","gaussianCurvature"],expected:{sampleCount:9,validityMask:Array(9).fill(1),gaussianCurvature:Array(9).fill(0)},
    tolerance:1e-12,units:"scene-unit^-2"}),
  native({id:"sphere-gaussian",title:"Gaussian curvature of the unit sphere",operationId:"surface.curvature.analytic-reference",
    input:{presetId:"sphere"},parameters:{resolutionU:3,resolutionV:3},assumptions:"Unit sphere; only the 3 interior samples are regular; poles excluded.",
    reference:"K=1/R²=1 at regular points; pole samples must be invalid.",
    fields:["sampleCount","validityMask","gaussianCurvature"],expected:{sampleCount:9,validityMask:[0,1,0,0,1,0,0,1,0],gaussianCurvature:[null,1,null,null,1,null,null,1,null]},
    tolerance:1e-9,units:"scene-unit^-2"}),
  native({id:"torus-gaussian",title:"Gaussian curvature on a torus",operationId:"surface.curvature.analytic-reference",
    input:{presetId:"torus"},parameters:{resolutionU:4,resolutionV:4},assumptions:"R=2, r=0.7; regular periodic grid; compare all 16 K values.",
    reference:"K(v)=cos(v)/(r(R+r cos(v))); v=0, π/2, π, 3π/2.",
    fields:["sampleCount","validityMask","gaussianCurvature"],expected:{sampleCount:16,validityMask:Array(16).fill(1),
      gaussianCurvature:Array.from({length:4},()=>[1/(0.7*2.7),0,-1/(0.7*1.3),0]).flat()},
    tolerance:1e-9,units:"scene-unit^-2"}),
];
export function prepareArchitectureExample(example:ArchitectureExample,revision=ARCHITECTURE_BUILD_REVISION) {
  const registered=ARCHITECTURE_EXAMPLES.find(item=>item.id===example.id);
  if(!registered||JSON.stringify(registered)!==JSON.stringify(example))throw new TypeError("Only unchanged reviewed example manifests are executable.");
  const operation=MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",example.operationId) as ScientificOperationDescriptor|undefined;
  if(!operation||operation.module===undefined||!operation.deterministic||operation.schemaCompleteness!=="complete")throw new TypeError("Unsupported example operation.");
  const steps:readonly ScientificWorkflowStep[]=[{id:"example",operationId:example.operationId,input:example.input,
    parameters:example.parameters,sourceReference:architectureEvidenceSource(example.id,example.version,revision)}];
  const host={environment:"browser" as const,implementations:Object.values(SCIENTIFIC_OPERATION_BINDINGS).map(binding=>binding.implementationId)};
  preflightScientificWorkflow({steps,host,bindings:SCIENTIFIC_OPERATION_BINDINGS});
  return {steps,host,operation};
}
export function compareArchitectureExample(example:ArchitectureExample,output:unknown) {
  const actual=example.fields&&output!==null&&typeof output==="object"?
    Object.fromEntries(example.fields.map(field=>[field,(output as Record<string,unknown>)[field]])):output;
  return {actual,...compareArchitectureReference(example.expected,actual,example.tolerance,example.units)};
}
/** Reuse the standalone workflow/experiment/run/evidence stores, with fresh IDs rather than overwriting an active document. */
export function retainArchitectureExample(example:ArchitectureExample,steps:readonly ScientificWorkflowStep[],run:ScientificWorkflowRun,
  revision=ARCHITECTURE_BUILD_REVISION) {
  const prepared=prepareArchitectureExample(example,revision);
  if(JSON.stringify(steps)!==JSON.stringify(prepared.steps))throw new TypeError("Example inputs changed.");
  if(run.steps.length!==1||run.steps[0].implementationId!==prepared.operation.implementationId||
    run.steps[0].operationVersion!==prepared.operation.version||run.steps[0].sourceReference!==steps[0].sourceReference)
    throw new TypeError("Run implementation or source identity does not match.");
  const suffix=crypto.randomUUID().replaceAll("-",""),savedAt=new Date().toISOString();
  const workflow=createScientificWorkflowDocument({id:`workflow_${suffix}`,title:example.title,savedAt,steps});
  const experiment=createScientificExperiment({schemaVersion:1,id:`experiment_${suffix}`,workflowId:workflow.id,title:example.title,savedAt,steps},workflow);
  const stored=createScientificWorkflowStoredRun({id:`run_${suffix}`,title:example.title,savedAt,steps,run,
    workflowId:workflow.id,experimentId:experiment.id});
  const comparison=compareArchitectureExample(example,stored.steps[0].output);
  const evidence=createScientificRunEvidence(stored,experiment,{validation:[{id:"architecture_reference",
    status:comparison.outcome==="pass"?"passed":comparison.outcome==="fail"?"failed":"unavailable",
    detail:JSON.stringify({reference:example.reference,assumptions:example.assumptions,expected:example.expected,
      actual:comparison.actual,tolerance:comparison.tolerance,units:comparison.units,maximumAbsoluteError:comparison.maximumAbsoluteError})}],
    conclusions:["Independent comparison is limited to the specified example fields and inputs; it is not release qualification."]});
  saveScientificWorkflowDocument(workflow);saveScientificExperiment(experiment);saveScientificWorkflowRun(stored);saveScientificRunEvidence(evidence);
  return {workflow,stored,evidence,comparison,module:prepared.operation.module};
}
