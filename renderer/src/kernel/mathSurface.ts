import { parseMathematicalExpression, prepareMathematicalParametricMap,
  mathematicalSurfaceCurvatureFromDifferential, structuralHash } from "@math3d/core";

const cosh="((exp(v)+exp(-v))/2)";
export const surfaces={
  sphere:["2*cos(v)*cos(u)","2*cos(v)*sin(u)","2*sin(v)"],
  torus:["(4+2*cos(v))*cos(u)","(4+2*cos(v))*sin(u)","2*sin(v)"],
  catenoid:[cosh+"*cos(u)",cosh+"*sin(u)","v"],
};
export function curvature(id:keyof typeof surfaces) {
  const axes=["u","v"].map(id=>({id,min:-Math.PI,max:Math.PI,periodic:false,includeMin:true,includeMax:true}));
  const components=surfaces[id].map(text=>{
    const parsed=parseMathematicalExpression(text,axes.map(({id})=>({id,name:id})));
    if(!parsed.ok)throw Error("Invalid chart");
    return parsed.ast;
  });
  const plan=prepareMathematicalParametricMap({axes,components,
    source:{kind:"native",id,revision:1,structuralHash:structuralHash(components)}});
  const result=mathematicalSurfaceCurvatureFromDifferential(plan.evaluate([0,0],{method:"automatic"}));
  if(result.status!=="value"||result.K===null||!Number.isFinite(result.K))throw Error("Undefined curvature");
  return result.K;
}
