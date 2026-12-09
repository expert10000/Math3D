import {Euler,Matrix4,Quaternion,Vector3} from "three";
import {geometryConstructedCurveSource,geometryConstructedSurfaceSource,type GeometryObject} from "./proceduralObjects";
import type {GeometryAnalyticSurfaceDefinition,ExactSurfaceVec3} from "./exactSurfaceAnalysis";
import type {GeometryAnalyticCurveDefinition,ExactCurveVec3} from "./exactCurveAnalysis";

export const geometryObjectWorldMatrix=(object:GeometryObject)=>{const t=object.transform;return new Matrix4().compose(
  new Vector3(t.position.x,t.position.y,t.position.z),new Quaternion().setFromEuler(new Euler(t.rotation.x*Math.PI/180,t.rotation.y*Math.PI/180,t.rotation.z*Math.PI/180)),new Vector3(t.scale.x,t.scale.y,t.scale.z));};
const tuple=(v:Vector3)=>v.toArray() as [number,number,number];
export function geometryConstructionSurface(object:GeometryObject):GeometryAnalyticSurfaceDefinition|null{
  if(object.type!=="constructed")return null;
  const sample=geometryConstructedSurfaceSource(object.params);if(!sample)return null;
  const matrix=geometryObjectWorldMatrix(object);if(Math.abs(matrix.determinant())<1e-12)return null;
  const evaluate=(u:number,v:number):ExactSurfaceVec3=>tuple(sample(u,v).applyMatrix4(matrix));
  const h=1e-4;
  const derivative=(u:number,v:number,du:number,dv:number):ExactSurfaceVec3=>{
    if(du===1&&!dv)return tuple(new Vector3(...evaluate(u+h,v)).sub(new Vector3(...evaluate(u-h,v))).multiplyScalar(1/(2*h)));
    if(dv===1&&!du)return tuple(new Vector3(...evaluate(u,v+h)).sub(new Vector3(...evaluate(u,v-h))).multiplyScalar(1/(2*h)));
    if(du===2)return tuple(new Vector3(...evaluate(u+h,v)).add(new Vector3(...evaluate(u-h,v))).addScaledVector(new Vector3(...evaluate(u,v)),-2).multiplyScalar(1/(h*h)));
    if(dv===2)return tuple(new Vector3(...evaluate(u,v+h)).add(new Vector3(...evaluate(u,v-h))).addScaledVector(new Vector3(...evaluate(u,v)),-2).multiplyScalar(1/(h*h)));
    return tuple(new Vector3(...evaluate(u+h,v+h)).sub(new Vector3(...evaluate(u+h,v-h))).sub(new Vector3(...evaluate(u-h,v+h))).add(new Vector3(...evaluate(u-h,v-h))).multiplyScalar(1/(4*h*h)));
  };
  return{id:`construction:${object.id}`,label:`${object.name} · ${object.params.constructionKind} source`,parameters:["u","v"],revision:1,
    domain:{u:{min:0,max:1,periodic:["surface-revolve","surface-loft"].includes(String(object.params.constructionKind)),seam:"none"},v:{min:0,max:1,periodic:false,seam:"none"}},
    trims:[],units:{parameters:["normalized","normalized"],position:"scene-unit"},orientation:{sign:1,description:"source chart orientation with world transform"},
    formula:["source.x(u,v)","source.y(u,v)","source.z(u,v)"],capabilities:{position:"exact",first:"sampled",second:"sampled"},
    evaluate,derivativeU:(u,v)=>derivative(u,v,1,0),derivativeV:(u,v)=>derivative(u,v,0,1),derivativeUU:(u,v)=>derivative(u,v,2,0),derivativeUV:(u,v)=>derivative(u,v,1,1),derivativeVV:(u,v)=>derivative(u,v,0,2)};
}
export function geometryConstructionCurve(object:GeometryObject|null):GeometryAnalyticCurveDefinition|null{
  if(!object||object.type!=="constructed"||!String(object.params.constructionKind).startsWith("curve-"))return null;
  const curve=geometryConstructedCurveSource(object.params);if(!curve)return null;
  const matrix=geometryObjectWorldMatrix(object),h=1e-4;
  const evalVector=(t:number)=>curve.getPoint(Math.max(0,Math.min(1,t))).applyMatrix4(matrix);
  const evaluate=(t:number):ExactCurveVec3=>tuple(evalVector(t));
  const kind=String(object.params.constructionKind);
  const spans=kind==="curve-polyline"?3:kind==="curve-composite"?5:0;
  // Domain-aware fourth-order stencils never repeat clamped endpoint samples.
  // Subtract a local value before differencing, then transform only the derivative.
  const derivative = (t: number, order: 1 | 2 | 3): ExactCurveVec3 => {
    const at = Math.max(0, Math.min(1, t));
    const direction = at < 2*h ? 1 : at > 1-2*h ? -1 : 0;
    const offsets = direction ? [0, 1, 2, 3, 4].map(value => value*direction) : [-2, -1, 0, 1, 2];
    const weights = direction
      ? order === 1 ? [-25, 48, -36, 16, -3] : order === 2 ? [35, -104, 114, -56, 11] : [-5, 18, -24, 14, -3]
      : order === 1 ? [1, -8, 0, 8, -1] : order === 2 ? [-1, 16, -30, 16, -1] : [-1, 2, 0, -2, 1];
    const origin = curve.getPoint(at), value = new Vector3();
    offsets.forEach((offset, index) => value.addScaledVector(curve.getPoint(at+offset*h).sub(origin), weights[index]));
    value.multiplyScalar((direction === -1 && order % 2 ? -1 : 1) / ((order === 3 ? 2 : 12) * h**order));
    const e = matrix.elements, {x, y, z} = value;
    return [e[0]*x+e[4]*y+e[8]*z, e[1]*x+e[5]*y+e[9]*z, e[2]*x+e[6]*y+e[10]*z];
  };
  return{id:`construction:${object.id}`,label:`${object.name} · actual curve source`,dimension:3,parameter:"t",domain:{min:0,max:1,closed:false},
    units:{parameter:"normalized",position:"scene-unit"},revision:1,orientation:"source parameter direction; world transform",formula:["source.x(t)","source.y(t)","source.z(t)"],
    capabilities:{position:"exact",first:"sampled",second:"sampled",third:"sampled",arcLength:"quadrature"},
    evaluate,derivative1:t=>derivative(t,1),derivative2:t=>derivative(t,2),derivative3:t=>derivative(t,3),
    ...(spans?{breakpoints:Array.from({length:spans-1},(_,i)=>(i+1)/spans)}:{})};
}
