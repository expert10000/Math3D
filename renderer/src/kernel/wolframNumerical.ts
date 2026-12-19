import {growth,odeStudy,boxExample,optimizationStudy,matrixStudy} from "./nativeExplorer";
export function compareNativeNumerics(raw:unknown){
  const wire=raw as {version:number;singular:number[];rank:number;event:number;point:number;value:number};
  if(wire?.version!==1||!Array.isArray(wire.singular)||wire.singular.length!==2)throw Error("Expected numerical reference v1.");
  const m=matrixStudy("3 0;0 2;0 0","1e-10"),ode=odeStudy(growth),opt=optimizationStudy(boxExample);
  if(!ode.event||opt.status!=="converged"||!opt.finalPoint)throw Error("Incomplete Native run.");
  const row=(quantity:string,native:number,wolfram:number,tolerance:number)=>{
    if(!Number.isFinite(wolfram)||!Number.isFinite(native))throw Error("Missing numerical value.");
    const error=Math.abs(wolfram-native);
    return {quantity,native,wolfram,tolerance,error,passes:error<=tolerance};
  };
  const rows=[row("σ₁",m.singularValues[0],wire.singular[0],1e-12),row("σ₂",m.singularValues[1],wire.singular[1],1e-12),
    row("Rank",m.numericalRank,wire.rank,0),row("Time at y = 2",ode.event.time,wire.event,1e-6),
    row("Minimizer",opt.finalPoint.point[0],wire.point,1e-12),row("Minimum",opt.finalPoint.value,wire.value,1e-12)];
  return {wire,rows,passes:rows.every(r=>r.passes)};
}
