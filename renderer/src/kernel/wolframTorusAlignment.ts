import {compareScienceSeries,evaluateMathematicalSurfaceMetric,parseMathematicalExpression,
  prepareMathematicalParametricMap,SCIENCE_PROVIDER_VERSION,structuralHash} from "@math3d/core";
import {isWolframTorusInput,isWolframTorusResult,TORUS_SAMPLE_COUNT,WOLFRAM_TORUS_TOLERANCE,
  type WolframTorusResult} from "@math3d/core/wolframTorusContract";
import {torusExpressions,torusRingAngle} from "../journeys/scientificComputationTorus";

const fields=["gaussian","mean"] as const;
const symbols=["u","v"].map(id=>({id,name:id}));
const axes=symbols.map(({id})=>({id,min:0,max:2*Math.PI,includeMin:true,includeMax:false,periodic:true}));
const tolerance={absolute:WOLFRAM_TORUS_TOLERANCE,relative:0};
type Samples={coordinates:number[];valid:boolean[];gaussian:number[];mean:number[]};
function grid(result:WolframTorusResult){
  if(!isWolframTorusInput(result.input)||!isWolframTorusResult(result,result.input))throw Error("Invalid Wolfram ring evidence.");
  return {coordinates:Array.from({length:TORUS_SAMPLE_COUNT},(_,i)=>torusRingAngle(result.input,i)),
    valid:Array<boolean>(TORUS_SAMPLE_COUNT).fill(true)};
}
// Also used on offline import. Only check the saved samples here, without rerunning the metric.
export function compareTorusRings(result:WolframTorusResult,native:Samples,nativeVersion:string){
  const wolfram=grid(result);
  const checks=fields.map(field=>{
    const unit=field==="gaussian"?"model^-2":"model^-1";
    const report=compareScienceSeries({...wolfram,unit,values:result.samples[field]},
      {coordinates:native.coordinates,valid:native.valid,unit,values:native[field]},tolerance);
    if(!report.agrees||report.count!==TORUS_SAMPLE_COUNT)throw Error("Mismatch in "+field+" curvature.");
    return {field,...report};
  });
  return {schemaVersion:1,orientation:"Xu-cross-Xv",secondConvention:"-normal.dot(Xij)",u:0,
    angleUnit:"rad",period:2*Math.PI,source:structuralHash(result),nativeVersion,native,checks};
}
export function alignTorusRings(result:WolframTorusResult){
  const native:Samples={...grid(result),gaussian:[],mean:[]};
  const components=Object.values(torusExpressions(result.input)).map(text=>{
    const p=parseMathematicalExpression(text,symbols);
    if(!p.ok)throw Error(p.diagnostic.message);
    return p.ast;
  });
  const plan=prepareMathematicalParametricMap({axes,components});
  for(const v of native.coordinates){
    const metric=evaluateMathematicalSurfaceMetric(plan,[0,v],{method:"automatic"});
    const a=metric.firstFundamentalForm,b=metric.secondFundamentalForm;
    if(metric.status!=="value"||!a||!b)throw Error("Missing Native ring.");
    const det=a.E*a.G-a.F*a.F;
    if(!(det>0))throw Error("Degenerate torus metric.");
    native.gaussian.push((b.e*b.g-b.f*b.f)/det);
    // Native uses +n.Xij. Reversing the second form negates H and leaves K invariant.
    native.mean.push(-(a.E*b.g-2*a.F*b.f+a.G*b.e)/(2*det));
  }
  return compareTorusRings(result,native,SCIENCE_PROVIDER_VERSION);
}
