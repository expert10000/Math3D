import {mathematicalSurfaceCurvatureFromDifferential,parseMathematicalExpression,
  prepareMathematicalParametricMap,structuralHash} from "@math3d/core";

export type CatenoidInput={radius:number;lower:number;upper:number;unit:"m"|"cm"|"model";
  azimuth:16|32|64;revision:number};
export function defineCatenoid(input:CatenoidInput){
  const {radius:a,lower,upper,unit,azimuth,revision}=input;
  if(![a,lower,upper].every(Number.isFinite)||a<1e-4||a>1e4||!(lower<upper)||
    Math.max(Math.abs(lower),Math.abs(upper))>5*a||upper-lower<.001*a||
    !["m","cm","model"].includes(unit)||![16,32,64].includes(azimuth)||
    !Number.isSafeInteger(revision)||revision<1)throw Error("Invalid Catenoid domain, unit, revision or resolution.");
  const radius="("+a+"*(exp(v/"+a+")+exp(-v/"+a+"))/2)";
  const definition={version:1,radius:a,lower,upper,unit,azimuth,axial:azimuth/2,revision,
    seam:"periodic-u-no-duplicate",orientation:"Xu-cross-Xv",layout:"axial-major",
    coordinates:[radius+"*cos(u)",radius+"*sin(u)","v"],units:{K:unit+"^-2",H:unit+"^-1",area:unit+"^2"}};
  return {...definition,hash:structuralHash(definition)};
}
export type CatenoidStudy=ReturnType<typeof defineCatenoid>;
export function validateCatenoid(study:CatenoidStudy){
  if(structuralHash(defineCatenoid(study))!==structuralHash(study))throw Error("Catenoid definition changed.");
}
export function catenoidReferenceAt(study:CatenoidStudy,u:number,v:number){
  const a=study.radius;
  if(!(u>=0&&u<2*Math.PI&&v>=study.lower&&v<=study.upper))throw Error("Outside the Catenoid chart.");
  const c=Math.cosh(v/a),k=1/(a*c*c);
  return {position:[a*c*Math.cos(u),a*c*Math.sin(u),v],K:-k*k,H:0,k1:k,k2:-k};
}
// Independent automatic differentiation of the same chart. Rotational symmetry
// makes a single azimuth per axial ring sufficient for the Native cross-check.
export function nativeCatenoid(study:CatenoidStudy){
  validateCatenoid(study);
  const symbols=["u","v"].map(id=>({id,name:id}));
  const components=study.coordinates.map(text=>{
    const p=parseMathematicalExpression(text,symbols);
    if(!p.ok)throw Error(p.diagnostic.message);
    return p.ast;
  });
  const plan=prepareMathematicalParametricMap({components,axes:[
    {id:"u",min:0,max:2*Math.PI,includeMin:true,includeMax:false,periodic:true},
    {id:"v",min:study.lower,max:study.upper,includeMin:true,includeMax:true,periodic:false}],
    source:{kind:"native",id:"catenoid",revision:study.revision,structuralHash:study.hash}});
  return (u:number,v:number)=>{
    const reference=catenoidReferenceAt(study,u,v);
    const r=mathematicalSurfaceCurvatureFromDifferential(plan.evaluate([u,v],{method:"automatic"}));
    if(r.status!=="value"||r.K===null||r.H===null)throw Error("Unavailable Native curvature.");
    const error=Math.max(Math.abs((r.K-reference.K)*study.radius**2),Math.abs(r.H*study.radius));
    if(!(error<=1e-10))throw Error("Native curvature disagrees with the reference.");
    return {u,v,K:r.K,H:r.H,error};
  };
}
