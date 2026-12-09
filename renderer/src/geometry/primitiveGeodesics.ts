import type { ExactSurfaceVec3, GeometryAnalyticSurfaceDefinition, GeometryIntrinsicPrimitive } from "./exactSurfaceAnalysis";
import type { IntrinsicEndpoint, IntrinsicGeodesicPath, IntrinsicParameterPoint } from "./intrinsicGeometry";

const TAU = 2*Math.PI;
const add = (a:ExactSurfaceVec3,b:ExactSurfaceVec3):ExactSurfaceVec3 => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub = (a:ExactSurfaceVec3,b:ExactSurfaceVec3):ExactSurfaceVec3 => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale = (a:ExactSurfaceVec3,s:number):ExactSurfaceVec3 => [a[0]*s,a[1]*s,a[2]*s];
const dot = (a:ExactSurfaceVec3,b:ExactSurfaceVec3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a:ExactSurfaceVec3,b:ExactSurfaceVec3):ExactSurfaceVec3 => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm = (a:ExactSurfaceVec3) => Math.hypot(...a);
const unit = (a:ExactSurfaceVec3):ExactSurfaceVec3 => scale(a,1/norm(a));
const lerp = (a:number,b:number,t:number) => a+(b-a)*t;
const wrap = (u:number,definition:GeometryAnalyticSurfaceDefinition) => definition.domain.u.min+(((u-definition.domain.u.min)%TAU)+TAU)%TAU;
const spherePoint = ({u,v}:IntrinsicParameterPoint):ExactSurfaceVec3 => [Math.sin(v)*Math.cos(u),Math.sin(v)*Math.sin(u),Math.cos(v)];
const sphereParameter = (p:ExactSurfaceVec3,definition:GeometryAnalyticSurfaceDefinition):IntrinsicParameterPoint => ({
  u:wrap(Math.atan2(p[1],p[0]),definition),v:Math.atan2(Math.hypot(p[0],p[1]),p[2]),
});
const orthogonal = (a:ExactSurfaceVec3):ExactSurfaceVec3 => {
  const i = Math.abs(a[0])<=Math.abs(a[1]) && Math.abs(a[0])<=Math.abs(a[2]) ? 0 : Math.abs(a[1])<=Math.abs(a[2]) ? 1 : 2;
  const axis:ExactSurfaceVec3 = i===0?[1,0,0]:i===1?[0,1,0]:[0,0,1];
  return unit(sub(axis,scale(a,dot(a,axis))));
};

/** IDs are labels, not mathematical authority. Only native capabilities with a complete, untrimmed chart qualify. */
export function intrinsicPrimitiveModel(definition:GeometryAnalyticSurfaceDefinition):GeometryIntrinsicPrimitive|null {
  const model=definition.intrinsicPrimitive,{u,v}=definition.domain;
  if(!model || definition.trims.length || ![u.min,u.max,v.min,v.max].every(Number.isFinite)
    || u.max<=u.min || v.max<=v.min || definition.capabilities.first!=="exact" || definition.capabilities.second!=="exact") return null;
  if(model.kind==="plane") return !u.periodic&&!v.periodic ? model : null;
  if(!u.periodic || u.max-u.min!==TAU || v.periodic || !Number.isFinite(model.radius) || model.radius<=0) return null;
  if(model.kind==="sphere") return v.min===0&&v.max===Math.PI ? model : null;
  return Number.isFinite(model.axialScale)&&model.axialScale>0 ? model : null;
}

export function primitiveGeodesicPaths(definition:GeometryAnalyticSurfaceDefinition,model:GeometryIntrinsicPrimitive,
  start:IntrinsicEndpoint,destination:IntrinsicEndpoint,count:number):IntrinsicGeodesicPath[] {
  if(model.kind==="plane") {
    const parameters=Array.from({length:count},(_,i)=>({u:lerp(start.u,destination.u,i/(count-1)),v:lerp(start.v,destination.v,i/(count-1))}));
    parameters[0]={u:start.u,v:start.v};parameters[count-1]={u:destination.u,v:destination.v};
    return [{id:"shortest",parameters,points:parameters.map(p=>definition.evaluate(p.u,p.v)),
      length:norm(sub(destination.surfacePoint,start.surfacePoint)),method:"analytic-plane",winding:0,complete:true}];
  }
  if(model.kind==="cylinder") {
    const paths:IntrinsicGeodesicPath[]=[-1,0,1].map(winding=>{
      const endU=destination.u+winding*TAU;
      const parameters=Array.from({length:count},(_,i)=>({u:lerp(start.u,endU,i/(count-1)),v:lerp(start.v,destination.v,i/(count-1))}));
      const points=parameters.map(p=>definition.evaluate(wrap(p.u,definition),p.v));
      points[0]=start.surfacePoint;points[count-1]=destination.surfacePoint;
      return {id:`winding-${winding}`,parameters,points,length:Math.hypot(model.radius*(endU-start.u),model.axialScale*(destination.v-start.v)),
        method:"analytic-cylinder-unwrapped",winding,complete:true};
    });
    paths.sort((a,b)=>a.length-b.length);
    const tied=paths.filter(p=>Math.abs(p.length-paths[0].length)<=32*Number.EPSILON*Math.max(p.length,paths[0].length));
    if(tied.length>1) tied.forEach(p=>{p.nonUnique=true;});
    return paths;
  }
  // Work in chart-local unit coordinates. Normalizing translated world points is incorrect.
  const a=spherePoint(start),b=spherePoint(destination),normal=cross(a,b),sine=norm(normal),cosine=Math.max(-1,Math.min(1,dot(a,b)));
  const angle=Math.atan2(sine,cosine);
  const antipodal=cosine<0&&sine<=8*Number.EPSILON;
  const tangent=antipodal||sine===0 ? orthogonal(a) : unit(cross(normal,a));
  const parameters=Array.from({length:count},(_,i)=>{
    const t=i/(count-1);
    const p=add(scale(a,Math.cos(angle*t)),scale(tangent,Math.sin(angle*t)));
    return sphereParameter(p,definition);
  });
  parameters[0]={u:start.u,v:start.v};parameters[count-1]={u:destination.u,v:destination.v};
  return [{id:"great-circle-shortest",parameters,points:parameters.map(p=>definition.evaluate(p.u,p.v)),length:model.radius*angle,
    method:"analytic-sphere-great-circle",winding:0,complete:true,...(antipodal?{nonUnique:true}:{})}];
}

export function primitiveSurfaceMeasures(definition:GeometryAnalyticSurfaceDefinition,model:GeometryIntrinsicPrimitive):{area:number;volume:number|null} {
  if(model.kind==="sphere") return {area:4*Math.PI*model.radius**2,volume:4*Math.PI*model.radius**3/3};
  const {u,v}=definition.domain;
  if(model.kind==="cylinder") return {area:TAU*model.radius*model.axialScale*(v.max-v.min),volume:null};
  const midU=(u.min+u.max)/2,midV=(v.min+v.max)/2;
  return {area:norm(cross(definition.derivativeU(midU,midV),definition.derivativeV(midU,midV)))*(u.max-u.min)*(v.max-v.min),volume:null};
}

/** Genuine intrinsic-distance contours. Incomplete finite-chart rings and rings beyond the cylinder cut locus are withheld. */
export function primitiveDistanceContours(definition:GeometryAnalyticSurfaceDefinition,model:GeometryIntrinsicPrimitive,
  start:IntrinsicEndpoint,radii:readonly number[]):Array<{distance:number;points:ExactSurfaceVec3[]}> {
  const a=spherePoint(start),e1=orthogonal(a),e2=cross(a,e1);
  const ru=definition.derivativeU(start.u,start.v),rv=definition.derivativeV(start.u,start.v);
  const E=dot(ru,ru),F=dot(ru,rv),G=dot(rv,rv),det=E*G-F*F;
  const planeX=model.kind==="plane"?unit(ru):[1,0,0] as const;
  const planeY=model.kind==="plane"?unit(cross(cross(ru,rv),ru)):[0,1,0] as const;
  return radii.flatMap(radius=>{
    if(!Number.isFinite(radius)||radius<=0) return [];
    if(model.kind==="cylinder" && radius>Math.PI*model.radius) return [];
    const parameters=Array.from({length:33},(_,i)=>{
      const angle=TAU*i/32;
      if(model.kind==="sphere") {
        const p=add(scale(a,Math.cos(radius/model.radius)),scale(add(scale(e1,Math.cos(angle)),scale(e2,Math.sin(angle))),Math.sin(radius/model.radius)));
        return sphereParameter(p,definition);
      }
      if(model.kind==="cylinder") return {u:wrap(start.u+radius*Math.cos(angle)/model.radius,definition),v:start.v+radius*Math.sin(angle)/model.axialScale};
      const displacement=add(scale(planeX,radius*Math.cos(angle)),scale(planeY,radius*Math.sin(angle)));
      const dU=dot(displacement,ru),dV=dot(displacement,rv);
      return {u:start.u+(G*dU-F*dV)/det,v:start.v+(E*dV-F*dU)/det};
    });
    if(parameters.some(p=>![p.u,p.v].every(Number.isFinite) || (!definition.domain.u.periodic&&(p.u<definition.domain.u.min||p.u>definition.domain.u.max))
      || p.v<definition.domain.v.min || p.v>definition.domain.v.max)) return [];
    return [{distance:radius,points:parameters.map(p=>definition.evaluate(p.u,p.v))}];
  });
}
