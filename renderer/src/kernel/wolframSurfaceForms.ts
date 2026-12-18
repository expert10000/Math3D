import {compileMathematicalNumericExpression,evaluateMathematicalSurfaceMetric,parseMathematicalExpression,
  prepareMathematicalParametricMap,requireBoundedMathData,validateMathematicalAst,type MathematicalNode} from "@math3d/core";

const symbols=["u","v"].map(id=>({id,name:id}));
const names=["plane","sphere","cylinder","saddle","torus"] as const;
type Patch={id:typeof names[number];domain:string;first:MathematicalNode[];second:MathematicalNode[]};
type Forms={version:1;provider:"wolfram";radius:number;tube:number;orientation:"Xu-cross-Xv";
  secondConvention:"-normal.dot(Xij)";patches:Patch[]};

export function checkPatchRadii(radius:number,tube:number){
  if(!Number.isInteger(radius)||!Number.isInteger(tube)||radius>10||tube<1||radius<=tube)
    throw Error("Use integer radii with 1 ≤ tube < radius ≤ 10.");
}
function coordinates(r:number,t:number) {
  const ring="("+r+"+"+t+"*cos(v))";
  return {
    plane:["2*u+v","3*v","0"],
    sphere:[r+"*cos(v)*cos(u)",r+"*cos(v)*sin(u)",r+"*sin(v)"],
    cylinder:[r+"*cos(u)",r+"*sin(u)","v"],
    saddle:["u","v","u*v"],
    torus:[ring+"*cos(u)",ring+"*sin(u)",t+"*sin(v)"]
  };
}
function exactNode(n:MathematicalNode):boolean {
  switch(n.kind){
    case "integer":case "rational":case "symbol":return true;
    case "multiply":case "add":return n.args.every(exactNode);
    case "call":return n.name==="cos"&&exactNode(n.args[0]);
    case "power":return exactNode(n.base)&&(n.exponent.kind==="integer"||n.exponent.kind==="rational");
    default:return false;
  }
}
function compile(node:MathematicalNode) {
  const ast=validateMathematicalAst({schemaVersion:1,symbols,root:node});
  if(!exactNode(ast.root))throw Error("Unsupported surface expression");
  return compileMathematicalNumericExpression(ast);
}
const keys=(value:object)=>Object.keys(value).sort().join();
/** Wolfram checks the symbolic identities. Native differentiates the original
 * coordinates independently at regular points, with a binary64 tolerance. */
export function compareSurfaceForms(input:unknown,expected?:{radius:number;tube:number}) {
  requireBoundedMathData(input);
  const data=input as Forms;
  if(keys(data)!=="orientation,patches,provider,radius,secondConvention,tube,version"||data.version!==1||
    data.provider!=="wolfram"||data.orientation!=="Xu-cross-Xv"||data.secondConvention!=="-normal.dot(Xij)"||
    !Array.isArray(data.patches)||data.patches.length!==names.length)throw Error("Invalid surface contract or orientation");
  checkPatchRadii(data.radius,data.tube);
  if(expected&&(expected.radius!==data.radius||expected.tube!==data.tube))throw Error("Patch input mismatch");
  const source=coordinates(data.radius,data.tube);
  const tolerance=1e-10;
  const checks=data.patches.map((p,index)=>{
    const sphere=p.id==="sphere";
    if(keys(p)!=="domain,first,id,second"||p.id!==names[index]||
       p.domain!==(sphere?"real, -pi/2 < v < pi/2":"real")||
       ![p.first,p.second].every(a=>Array.isArray(a)&&a.length===3))throw Error("Invalid patch, domain or form shape");
    const formulas=[...p.first,...p.second].map(compile);
    const axes=symbols.map(({id})=>{
      const latitude=sphere&&id==="v",max=latitude?Math.PI/2:4;
      return {id,min:-max,max,includeMin:!latitude,includeMax:!latitude,periodic:false};
    });
    const components=source[p.id].map(text=>{
      const parsed=parseMathematicalExpression(text,symbols);
      if(!parsed.ok)throw Error(parsed.diagnostic.message);
      return parsed.ast;
    });
    const plan=prepareMathematicalParametricMap({axes,components});
    const points=[[0,0],[.35,-.67],[-1.2,.26],[1.7,1.1],[-.4,-1.3]];
    if(p.id==="torus")points.push([0,Math.PI],[.2,Math.PI/2]);
    let maxRelativeError=0;
    for(const [u,v] of points){
      const metric=evaluateMathematicalSurfaceMetric(plan,[u,v],{method:"automatic"});
      const a=metric.firstFundamentalForm,b=metric.secondFundamentalForm;
      if(metric.status!=="value"||!a||!b)throw Error("Native metric unavailable for "+p.id);
      // Native uses +n.Xij, while the established Wolfram torus record uses -n.Xij.
      const native=[a.E,a.F,a.G,-b.e,-b.f,-b.g];
      formulas.forEach((f,i)=>{
        const value=f.evaluate({u,v}).value;
        if(typeof value!=="number"||!Number.isFinite(value))throw Error("Undefined form on "+p.id);
        const error=Math.abs(value-native[i])/Math.max(1,Math.abs(native[i]));
        if(!Number.isFinite(error)||error>tolerance)throw Error("Form mismatch on "+p.id+" at index "+i);
        maxRelativeError=Math.max(maxRelativeError,error);
      });
    }
    return {patch:p.id,points:points.length,entries:6*points.length,maxRelativeError};
  });
  return {data,checks,tolerance,method:"native automatic differentiation",precision:"binary64"};
}
