import { Vector3 } from "three";
import { evaluateDirectedRecipe, type DirectedConstraint, type ConstraintKind } from "./directedConstraints";
import { DEG, resolveAnchor, rotationOf, vector, type ConstraintAnchor, type LocalMeshLookup } from "./constraintAnchors";
import type { GeometryObject } from "./proceduralObjects";

export type ConstraintResidual={linear:number[];angular:number[];points:Vector3[];outlines:Vector3[][]};
export const LINEAR_TOLERANCE=1e-6;
export const ANGULAR_TOLERANCE=1e-6*DEG;
const direction=(v:Vector3)=>{if(v.lengthSq()<1e-24)throw Error("Reference has no direction.");return v.clone().normalize();};
const cross=(a:Vector3,b:Vector3)=>a.clone().cross(b);
const radius=(o:GeometryObject)=>{
  const {x,y,z}=o.transform.scale,r=Number(o.params.radius??1)*x;
  if(o.type!=="sphere"||!(r>0)||Math.abs(x-y)>1e-10*Math.max(1,x)||Math.abs(x-z)>1e-10*Math.max(1,x))throw Error("Requires uniformly scaled spheres.");
  return r;
};
const width=(o:GeometryObject)=>{
  if(o.type!=="box"&&o.type!=="plane")throw Error("Choose a picked edge, box or plane.");
  const w=Number(o.params.width)*(o.type==="plane"&&o.params.axis==="yz"?o.transform.scale.z:o.transform.scale.x);
  if(!(w>0))throw Error("Invalid width.");return w;
};
export function allowedAnchor(kind:ConstraintKind,side:"target"|"source",anchor:ConstraintAnchor["kind"]):boolean {
  if(["Coincident","Fixed distance","Symmetric"].includes(kind))return anchor==="vertex";
  if(["Parallel","Perpendicular","Fixed angle"].includes(kind))return anchor==="edge"||anchor==="face";
  if(kind==="Collinear"||kind==="Equal length")return anchor==="edge";
  if(kind==="Coplanar")return anchor==="face";
  if(kind==="Point on line")return anchor===(side==="target"?"vertex":"edge");
  if(kind==="Point on plane")return anchor===(side==="target"?"vertex":"face");
  if(["Point on curve","Point on surface","Point on Z axis"].includes(kind))return side==="target"&&anchor==="vertex";
  if(kind==="Tangent")return side==="source"&&anchor==="face";
  return false;
}
export function geometryResidual(c:DirectedConstraint,lookup:(id:string)=>GeometryObject,mesh:LocalMeshLookup):ConstraintResidual {
  for(const [side,a] of [["target",c.targetAnchor],["source",c.sourceAnchor]] as const)if(a&&!allowedAnchor(c.kind,side,a.kind))
    throw Error("Unsupported "+side+" reference for "+c.kind+".");
  const a=lookup(c.target),b=c.kind==="Fixed radius"?a:lookup(c.source!);
  const A=resolveAnchor(a,c.targetAnchor,mesh),B=resolveAnchor(b,c.sourceAnchor,mesh);
  const p=A.point,q=B.point,delta=p.clone().sub(q);
  const result:ConstraintResidual={linear:[],angular:[],points:c.kind==="Fixed radius"?[p]:[p,q],outlines:[A.outline,B.outline]};
  const lin=(v:Vector3)=>{result.linear=v.toArray();};
  const ang=(v:Vector3)=>{result.angular=v.toArray();};
  const dirA=()=>direction(c.targetAnchor?.kind==="face"?A.normal:A.direction);
  const dirB=()=>direction(c.sourceAnchor?.kind==="face"?B.normal:B.direction);
  const equalDirections=(x:Vector3,y:Vector3)=>{
    // Express the unsigned angular deviation in radians, retaining its cross-product axis.
    const normal=cross(x,y),length=normal.length();
    ang(length>1e-14?normal.multiplyScalar(Math.atan2(length,Math.abs(x.dot(y)))/length):normal);
  };
  switch(c.kind){
    case "Coincident": lin(delta);break;
    case "Concentric": radius(a);radius(b);lin(delta);break;
    case "Fixed distance":
      if(c.value===0)lin(delta);else result.linear=[delta.length()-c.value!];break;
    case "Point on Z axis":lin(cross(delta,new Vector3(0,0,1).applyQuaternion(rotationOf(b))));break;
    case "Point on line":lin(cross(delta,dirB()));break;
    case "Point on plane":result.linear=[delta.dot(direction(B.normal))];break;
    case "Parallel":equalDirections(dirA(),dirB());break;
    case "Perpendicular":result.angular=[Math.asin(Math.max(-1,Math.min(1,dirA().dot(dirB()))))];break;
    case "Collinear":lin(cross(delta,dirB()));equalDirections(dirA(),dirB());break;
    case "Coplanar":result.linear=[delta.dot(direction(B.normal))];equalDirections(direction(A.normal),direction(B.normal));break;
    case "Fixed angle":{
      const x=dirA(),y=dirB();
      if(c.value===0||c.value===180)ang(x.sub(y.multiplyScalar(c.value===180?-1:1)));
      else result.angular=[Math.atan2(cross(x,y).length(),x.dot(y))-c.value!*DEG];
      break;
    }
    case "Match orientation":{
      const relative=rotationOf(a).invert().multiply(rotationOf(b)),v=new Vector3(relative.x,relative.y,relative.z);
      const n=v.length(),sign=relative.w<0?-1:1;
      ang(n?v.multiplyScalar(sign*2*Math.atan2(n,Math.abs(relative.w))/n):v);break;
    }
    case "Equal length":result.linear=[(A.length??width(a))-(B.length??width(b))];break;
    case "Equal radius":result.linear=[radius(a)-radius(b)];break;
    case "Fixed radius":result.linear=[radius(a)-c.value!];break;
    case "Tangent":
      if(c.sourceAnchor?.kind==="face"||b.type==="plane")result.linear=[delta.dot(direction(B.normal))-(c.side??1)*radius(a)];
      else if(b.type==="sphere")result.linear=[delta.length()-radius(a)-radius(b)];
      else throw Error("Choose a plane, face or sphere as tangent source.");
      break;
    case "Symmetric":{
      const m=resolveAnchor(lookup(c.mirror!),undefined,mesh);
      const reflected=q.clone().addScaledVector(m.normal,-2*q.clone().sub(m.point).dot(m.normal));
      lin(p.clone().sub(reflected));result.points=[p,reflected,m.point];break;
    }
    case "Point on curve":case "Point on surface":{
      const target={...a,transform:{...a.transform,position:{x:p.x,y:p.y,z:p.z}}};
      const desired=vector(evaluateDirectedRecipe(c,target,lookup).transform.position);
      lin(p.clone().sub(desired));result.points=[p,desired];break;
    }
  }
  if([...result.linear,...result.angular].some(v=>!Number.isFinite(v)))throw Error("Nonfinite residual.");
  return result;
}
export const residualMagnitude=(r:ConstraintResidual)=>({residual:Math.hypot(...r.linear),angularResidual:Math.hypot(...r.angular)/DEG});
export const residualSatisfied=(r:ConstraintResidual)=>Math.hypot(...r.linear)<=LINEAR_TOLERANCE&&Math.hypot(...r.angular)<=ANGULAR_TOLERANCE;
