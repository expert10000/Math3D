import {structuralHash} from "./documentIdentity";
import {MATH3D_PLATFORM_DISCOVERY,validateDiscoveryJsonValue,type ScientificOperationDescriptor} from "./platformDiscovery";
import {moduleScientificOperationBindings} from "./moduleScientificOperations";
import {checkScienceExecution,SCIENCE_PROVIDER_VERSION} from "./scientificExecutionProject";
import {requireBoundedMathData} from "./mathematicalCertificate";

export function strictScienceReplay(value:unknown){
  const run=checkScienceExecution(value);
  const {request,result,contracts:[c]}=run.receipt;
  const descriptor=MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",c.operationId) as ScientificOperationDescriptor|null;
  const binding=moduleScientificOperationBindings[c.operationId];
  if(run.providerVersion!==SCIENCE_PROVIDER_VERSION||!descriptor||!binding||
    descriptor.version!==c.version||descriptor.implementationId!==c.implementationId||
    binding.implementationId!==c.implementationId)throw Error("Strict replay blocked by unavailable binding or version.");
  if(!validateDiscoveryJsonValue(descriptor.inputSchema,request.input)||
     !validateDiscoveryJsonValue(descriptor.parameterSchema,request.parameters)||
     !validateDiscoveryJsonValue(descriptor.outputSchema,result.output))throw Error("Invalid replay contract.");
  const output=binding.execute(request.input);
  return {mode:"strict-replay" as const,run:structuralHash(run),contract:c,output,
    agrees:structuralHash(output)===structuralHash(result.output)};
}

// Factors convert a value into the common base unit of its dimension.
const units={
  "1":["scalar",1],m:["length",1],cm:["length",.01],"m^2":["area",1],"cm^2":["area",.0001],
  "m^-1":["mean",1],"cm^-1":["mean",100],"m^-2":["gaussian",1],"cm^-2":["gaussian",10000],
  "model^-1":["model-mean",1],"model^-2":["model-gaussian",1]
} as const;
export type ScienceSeries={unit:keyof typeof units;coordinates:number[];valid:boolean[];values:(number|null)[]};
export type ScienceTolerance={absolute:number;relative:number};
export function compareScienceSeries(left:ScienceSeries,right:ScienceSeries,tolerance:ScienceTolerance){
  requireBoundedMathData({left,right,tolerance});
  const {absolute,relative}=tolerance;
  if(![absolute,relative].every(x=>Number.isFinite(x)&&x>=0))throw Error("Declare finite nonnegative tolerances.");
  const n=left.coordinates.length;
  for(const s of [left,right]){
    if(!Object.prototype.hasOwnProperty.call(units,s.unit)||!n||
      ![s.coordinates,s.valid,s.values].every(a=>Array.isArray(a)&&a.length===n)||
      new Set(s.coordinates).size!==n)throw Error("Invalid unit or grid.");
  }
  const [dimension,scale]=units[left.unit],[other,factor]=units[right.unit];
  if(dimension!==other)throw Error("Incompatible units.");
  let count=0,maxAbsoluteError=0,agrees=true;
  for(let i=0;i<n;i++){
    if(!Number.isFinite(left.coordinates[i])||left.coordinates[i]!==right.coordinates[i]||
      typeof left.valid[i]!=="boolean"||left.valid[i]!==right.valid[i])throw Error("Coordinate or mask mismatch.");
    const a=left.values[i],raw=right.values[i];
    if(!left.valid[i]){
      if(a!==null||raw!==null)throw Error("Masked samples must be null.");
      continue;
    }
    if(typeof a!=="number"||typeof raw!=="number")throw Error("Missing sample.");
    const b=raw*(factor/scale),delta=Math.abs(a-b),limit=absolute+relative*Math.max(Math.abs(a),Math.abs(b));
    if(!Number.isFinite(delta)||!Number.isFinite(limit))throw Error("Comparison overflow.");
    count++;
    maxAbsoluteError=Math.max(maxAbsoluteError,delta);
    if(delta>limit)agrees=false;
  }
  if(!count)throw Error("No comparable samples.");
  return {mode:"new-numerical-comparison" as const,left:structuralHash(left),right:structuralHash(right),
    tolerance,unit:left.unit,count,maxAbsoluteError,agrees};
}
